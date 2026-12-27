import secrets


def test_passkey_challenge_cannot_reset_an_account(admin):
    credentials = dict(email="admin@example.org", slug="north")
    nonce = admin.api("auth/passkeys/options", credentials)["challenge"]
    admin.api("auth/verify", dict(token=nonce, password=secrets.token_urlsafe(24)), 409)
    assert (
        admin.api("auth/login", dict(**credentials, password=admin.password))["user"][
            "id"
        ]
        == admin.user["id"]
    )
