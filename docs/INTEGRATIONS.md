# Integration Notes

## Payment rails

Provider adapters should normalise external transactions into the internal Payment model while preserving the original provider payload/reference.

Potential adapters:
- SchoolPay
- Bank feeds/statements
- Mobile Money / payment aggregator
- Card payment provider
- Cash entry workflow

## Messaging

Africa's Talking can be the first SMS and later USSD implementation, but the application should call a MessagingProvider interface rather than hard-code one vendor.

## Local language

Sunbird AI can be implemented behind a LanguageService interface. Translation failure must never stop registration, payment or settlement workflows.

## School payment destinations

The active support workflow offers only school-verified SchoolPay, bank, and mobile-money destinations. A donor's pledge remains pending until an authorized school user independently confirms settlement against the provider reference. No wallet-based payment option is currently offered.
