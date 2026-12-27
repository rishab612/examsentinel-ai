import hmac
import json
import secrets
import time

import pytest

from backend import billing
from backend.db import Org, Subscription, session


@pytest.mark.parametrize("provider", ["stripe", "razorpay"])
def test_hosted_activation_and_replay(admin, provider, monkeypatch):
    secret = secrets.token_hex(22)
    for name in ("KEY", "SECRET", "WEBHOOK_SECRET", "BUSINESS"):
        monkeypatch.setenv(provider.upper() + "_" + name, secret)

    def checkout(s):
        s.reference = "sub_abc"
        s.checkout = "cs_test"
        return (
            "https://checkout.stripe.com/example"
            if provider == "stripe"
            else "https://rzp.io/example"
        )

    monkeypatch.setattr(billing, "create_link", checkout)
    admin.api("billing/checkout", dict(plan="business", provider=provider))
    with session(False) as s:
        org = s.find(Org)
        s.bind_org(org.id, False)
        meta = dict(org=org.id, order=s.find(Subscription).id)
    stamp = int(time.time())

    def deliver(cancelled=False):
        if provider == "stripe":
            obj = dict(
                id="sub_abc" if cancelled else "cs_test",
                subscription="sub_abc",
                metadata=meta,
                payment_status="paid",
            )
            payload = dict(
                id="evt_2" if cancelled else "evt_1",
                object="event",
                created=stamp,
                type="customer.subscription.deleted"
                if cancelled
                else "checkout.session.completed",
                data=dict(object=obj),
            )
        else:
            obj = dict(
                id="sub_abc",
                notes=meta,
                plan_id=secret,
                status="cancelled" if cancelled else "active",
            )
            payload = dict(
                event="subscription." + obj["status"],
                created_at=stamp,
                payload=dict(subscription=dict(entity=obj)),
            )
        raw = json.dumps(payload).encode()
        headers = {"Content-Type": "application/json"}
        if provider == "stripe":
            sig = hmac.digest(
                secret.encode(), str(stamp).encode() + b"." + raw, "sha256"
            ).hex()
            headers.update({"stripe-signature": f"t={stamp},v1={sig}"})
        else:
            headers.update(
                {
                    "x-razorpay-signature": hmac.digest(
                        secret.encode(), raw, "sha256"
                    ).hex()
                }
            )
        path = "/api/v1/webhooks/" + provider
        assert admin.post(path, headers=headers, content=raw + b" ").status_code == 400
        response = admin.post(path, headers=headers, content=raw)
        assert response.status_code == 200, response.text
        return response.json()

    deliver()
    assert deliver()["duplicate"]
    assert admin.api("billing")["current"] == "business"
    assert len(admin.api("billing")["history"]) == 1
    deliver(True)
    assert admin.api("billing")["current"] == "trial"
