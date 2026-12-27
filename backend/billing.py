"""Hosted subscription checkout. Signed provider events are authoritative."""

import hashlib
import hmac
import json
import os
import re
from typing import Literal
from urllib.parse import urlparse

import requests
import stripe
from fastapi import APIRouter, HTTPException, Request
from starlette.concurrency import run_in_threadpool

from .auth import Body, Ctx, get, pick, require
from .db import ORIGIN, Delivery, Member, Notice, Org, Subscription, now, session

router = APIRouter()


class Plan(Body):
    provider: Literal["stripe", "razorpay"]
    plan: Literal["professional", "business", "enterprise"]


def price(provider, plan):
    return os.getenv(f"{provider}_{plan}".upper())


def enabled(provider):
    return all(
        os.getenv(provider.upper() + "_" + x)
        for x in (
            ["KEY", "WEBHOOK_SECRET"]
            if provider == "stripe"
            else ["KEY", "SECRET", "WEBHOOK_SECRET"]
        )
    )


def razor(path, data):
    r = requests.post(
        "https://api.razorpay.com/v1/subscriptions" + path,
        json=data,
        auth=(os.environ["RAZORPAY_KEY"], os.environ["RAZORPAY_SECRET"]),
        timeout=10,
        allow_redirects=False,
    )
    r.raise_for_status()
    return r.json()


def options():
    return [
        {"provider": p, "plan": v}
        for p in ["stripe", "razorpay"]
        if enabled(p)
        for v in ["professional", "business", "enterprise"]
        if price(p, v)
    ]


@router.get("/billing")
def billing(c: Ctx):
    c.allow("admin")
    return {
        "plans": options(),
        "current": c.o.plan,
        "subscriptions": [
            pick(r, "id plan provider state created") for r in c.s.rows(Subscription)
        ],
        "history": [
            pick(r, "created provider event amount currency reference")
            for r in c.s.rows(Delivery)
        ],
    }


def create_link(sub):
    meta = {"org": sub.org, "order": sub.id}
    if sub.provider == "stripe":
        checkout = stripe.checkout.Session.create(
            api_key=os.environ["STRIPE_KEY"],
            mode="subscription",
            line_items=[dict(price=sub.price, quantity=1)],
            allow_promotion_codes=True,
            metadata=meta,
            subscription_data={"metadata": meta},
            success_url=ORIGIN + "/#/app/settings",
            cancel_url=ORIGIN + "/#/app/settings",
            idempotency_key=sub.id,
        )
        sub.checkout = checkout.id
        return checkout.url
    subscription = razor(
        "",
        dict(
            plan_id=sub.price,
            total_count=int(os.getenv("RAZORPAY_CYCLES", "12")),
            quantity=1,
            customer_notify=True,
            notes=meta,
            expire_by=int(now()) + 1800,
        ),
    )
    sub.reference = subscription["id"]
    return subscription["short_url"]


@router.post("/billing/checkout")
def checkout(c: Ctx, b: Plan):
    c.allow("admin")
    require(b.model_dump() in options(), "This provider is not configured", 409)
    require(not c.o.customer, "A subscription already exists", 409)
    sub = c.s.find(
        Subscription,
        Subscription.state == "pending",
        Subscription.created > now() - 1800,
    )
    if sub:
        require(
            sub.provider == b.provider and sub.plan == b.plan,
            "A checkout is already pending",
            409,
        )
        return {"url": sub.link}
    sub = c.s.put(Subscription, price=price(b.provider, b.plan), **b.model_dump())
    try:
        link = create_link(sub)
    except (requests.RequestException, stripe.StripeError, KeyError, ValueError):
        raise HTTPException(502, "Checkout unavailable")
    uri = urlparse(link)
    require(
        uri.scheme == "https"
        and uri.hostname in ("checkout.stripe.com", "rzp.io", "rzp.in", "razorpay.com"),
        "Invalid provider link",
        502,
    )
    sub.link = link
    c.log("checkout requested", sub.id)
    return {"url": link}


@router.post("/billing/cancel")
def cancel(c: Ctx):
    c.allow("admin")
    sub = get(c.s, Subscription, c.o.customer)
    require(
        sub.state in ("active", "past_due")
        and re.fullmatch(r"sub_[A-Za-z0-9]+", sub.reference),
        "No active subscription",
        409,
    )
    try:
        if sub.provider == "stripe":
            stripe.Subscription.modify(
                sub.reference,
                cancel_at_period_end=True,
                api_key=os.environ["STRIPE_KEY"],
            )
        else:
            razor("/" + sub.reference + "/cancel", {"cancel_at_cycle_end": 1})
    except (requests.RequestException, stripe.StripeError, KeyError):
        raise HTTPException(502, "Provider could not confirm cancellation")
    sub.state = "cancelling"
    c.log("cancellation requested", sub.id)
    return {}


def verify(provider, raw, headers):
    secret = os.getenv(provider.upper() + "_WEBHOOK_SECRET")
    require(secret, "Webhook disabled", 404)
    try:
        if provider == "stripe":
            stripe.Webhook.construct_event(
                raw, headers.get("stripe-signature", ""), secret, tolerance=300
            )
        else:
            expected = hmac.digest(secret.encode(), raw, "sha256").hex()
            require(
                hmac.compare_digest(expected, headers.get("x-razorpay-signature", "")),
                "Invalid signature",
                400,
            )
        return json.loads(raw)
    except (
        ValueError,
        stripe.SignatureVerificationError,
        KeyError,
        TypeError,
        AttributeError,
    ):
        raise HTTPException(400, "Invalid webhook")


def process(provider, raw, headers):
    ev = verify(provider, raw, headers)
    try:
        stripe_event = provider == "stripe"
        event = ev["type"] if stripe_event else ev["event"]
        if stripe_event:
            if event not in (
                "checkout.session.completed",
                "customer.subscription.updated",
                "customer.subscription.deleted",
                "invoice.paid",
                "invoice.payment_failed",
            ):
                return {}
            data = ev["data"]["object"]
            is_invoice = event.startswith("invoice.")
            meta = (
                (data.get("parent") or {}).get("subscription_details")
                or data.get("subscription_details")
                or {}
            )
            tags = meta.get("metadata") if is_invoice else data.get("metadata")
            ref = (
                (meta.get("subscription") or data.get("subscription"))
                if is_invoice
                else data.get("subscription")
                if event == "checkout.session.completed"
                else data["id"]
            )
            status = (
                "cancelled"
                if event.endswith("deleted")
                else "past_due"
                if event.endswith("failed")
                else "active"
                if is_invoice or data.get("payment_status") == "paid"
                else data.get("status")
            )
            stamp = ev["created"]
            eid = ev["id"]
            amount = data.get("amount_paid") if is_invoice else None
            currency = data.get("currency", "")
        else:
            if not event.startswith("subscription."):
                return {}
            data = ev["payload"]["subscription"]["entity"]
            tags = data.get("notes")
            ref = data["id"]
            payment = ev["payload"].get("payment", {}).get("entity", {})
            status = {"completed": "cancelled", "halted": "past_due"}.get(
                data["status"], data["status"]
            )
            stamp = ev["created_at"]
            eid = hashlib.sha256(raw).hexdigest()
            amount = payment.get("amount")
            currency = payment.get("currency", "")
        if not tags or not tags.get("org") or not tags.get("order"):
            return {}
        if not ref or not re.fullmatch("sub_[A-Za-z0-9]+", ref):
            return {}
    except (ValueError, KeyError, TypeError, AttributeError):
        raise HTTPException(400, "Malformed provider event")
    with session() as s:
        s.bind_org(tags["org"])
        org = get(s, Org, tags["org"])
        sub = get(s, Subscription, tags["order"])
        require(
            sub.provider == provider and (not sub.reference or sub.reference == ref),
            "Wrong subscription",
            409,
        )
        if not stripe_event:
            require(sub.price == data["plan_id"])
        elif event == "checkout.session.completed":
            require(sub.checkout == data["id"])
        elif event == "customer.subscription.updated":
            require(sub.price == data["items"]["data"][0]["price"]["id"])
        identifier = provider + "-" + eid
        if s.get(Delivery, identifier):
            return {"duplicate": True}
        s.put(
            Delivery,
            id=identifier,
            provider=provider,
            event=event,
            reference=ref,
            amount=amount,
            currency=currency,
        )
        if (
            stamp < sub.updated
            or sub.state == "cancelled"
            or (org.customer and org.customer != sub.id)
        ):
            return {}
        sub.updated = stamp
        sub.reference = ref
        if status in ("cancelled", "canceled", "unpaid"):
            sub.state = "cancelled"
            org.customer = ""
            org.plan = "trial"
        elif status == "active":
            if sub.state != "cancelling":
                sub.state = "active"
            org.customer = sub.id
            org.plan = sub.plan
        elif status == "past_due":
            sub.state = "past_due"
        for user in s.rows(Member, Member.role == "admin"):
            s.put(Notice, owner=user.id, message=f"Subscription • {provider} • {event}")
        s.audit(provider, event, sub.id)
        return {"received": True}


@router.post("/webhooks/{provider}")
async def webhook(provider: Literal["stripe", "razorpay"], request: Request):
    payload = await request.body()
    return await run_in_threadpool(process, provider, payload, request.headers)
