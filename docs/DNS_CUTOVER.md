# DNS cutover plan for nextnews.online

**Done on 22 December 2026 at 23:10 Dhaka time, approved and entered by the owner.** What happened:

- The owner added Hostinger's ownership TXT record on `@` and changed the two records below. The domain was then connected in hPanel, and the certificate was active within minutes.
- Hostinger then changed the public answers itself: `www` is now a CNAME to `www.nextnews.online.cdn.hstgr.net`, and `@` answers with Hostinger CDN addresses. Do not set them back to `82.29.157.159`.
- All email records and the Google verification record are unchanged.
- The temporary address of the production site stopped working.

The plan as it was prepared:

## Before anything else

The domain is registered with Hostinger and its zone is served by Hostinger (`hermes` and `artemis.dns-parking.com`), but it is not in the Hostinger account that holds the hosting plan. The owner must have access to the account that holds the domain. Two ways, neither changes nameservers:

- Leave the domain where it is. When the website is connected, hPanel shows a TXT value to prove ownership; add it to the zone in the domain's account ([Hostinger](https://www.hostinger.com/support/4771440-how-to-verify-domain-ownership-at-hostinger/)). It can take up to 24 hours, so do this well before the switch.
- Move the domain to the hosting account, free of charge ([Hostinger](https://www.hostinger.com/support/4068055-how-to-move-a-domain-between-hostinger-accounts/)). Check afterwards that every record below is still there.

## Backup of the current public records

Read on 22 December 2026 from the owner's screenshot of the zone in hPanel (7 records) and confirmed against public DNS. The name servers come from public DNS. Take a new copy just before the change.

| Name | Type | Value | TTL | At cutover |
|---|---|---|---:|---|
| `@` | A | `216.198.79.1` | 300 | **Replace** |
| `www` | CNAME | `1295d815821d8405.vercel-dns-013.com` | 300 | **Replace** |
| `@` | TXT | `google-site-verification=uTP8u6S8BHMkdJOYV_43r_7xe5pfjH1U76ifM3NvXKI` | 3600 | Keep |
| `send.auth` | CNAME | `send.forge.rmta.net` | 3600 | Keep (email, SPF and bounces) |
| `rsend.auth` | CNAME | `rsend-apne1.forge.rmta.net` | 3600 | Keep (email, SPF and bounces) |
| `resend._domainkey.auth` | TXT | `p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDKDXXFXIGw31eSovDmVu1ytXKCAQxkZ7M9vun/GdwEdufaYu3Okr4/aPyIyvVFIRxPNwPUdwAGGNB0+6UeeiA2YBi0iVxbsl8CeuaKQtKlk2O8RXcClnRHgCDV62AKpBnacKwe6HS8aPj8C6LYANZexBVZLYBpH4Czk3SFukDbCwIDAQAB` | 14400 | Keep (email, DKIM) |
| `_dmarc.auth` | TXT | `v=DMARC1; p=none;` | 14400 | Keep |
| `@` | NS | `hermes.dns-parking.com`, `artemis.dns-parking.com` | 21600 | Keep |

No MX, AAAA or CAA record was found on the bare domain, and no DMARC record.

## Records to change

| Name | Type | New value | TTL |
|---|---|---|---:|
| `@` | A | `82.29.157.159` | 300 |
| `www` | CNAME | `nextnews.online` | 300 |

`82.29.157.159` is the address hPanel shows for the production site today. Use the value hPanel shows when the domain is connected if it differs: it changes when the server location changes, and Hostinger may offer its CDN records instead (another site on this plan uses `www.<domain>.cdn.hstgr.net`).

## Order

1. Decide the server location first. A transfer changes the address, locks the panel for up to 4 hours, and the temporary addresses stop working ([Hostinger](https://support.hostinger.com/en/articles/5577027-how-to-transfer-your-hosting-plan-to-a-different-server)).
2. Export the zone. Prove ownership with the TXT record.
3. In the production site, open Domains, press **Connect domain** and enter `nextnews.online`; check that `www` is served by the same site. hPanel says the temporary address works until a domain is connected, so finish every check that needs it first. If hPanel offers to change nameservers or replace the zone, decline.
4. Change the two records.
5. Wait for the certificate, then run the checks in [DEPLOYMENT_CHECKLIST.md](DEPLOYMENT_CHECKLIST.md).

Both records already have a TTL of 300 seconds, so most visitors follow within about five minutes.

## Undoing it

Restore the two old values. They lead to Vercel, which is disabled (402), so this only helps once Vercel is active again. For a fault in the new site use the rollback in [ROLLBACK.md](ROLLBACK.md), which needs no DNS change.
