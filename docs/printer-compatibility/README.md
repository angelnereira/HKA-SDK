# TFHKA Printer Compatibility Kit v1.0

Research and starter profiles for low-friction discovery/configuration of the printer models previously proposed for the Panama electronic invoicing renderer. The catalog contains **13 JSON profiles**, including model/SKU variants and explicitly blocked or unverified entries.

## Contents
- `presets/*.json`: model and SKU-aware profiles.
- `schemas/printer-preset.schema.json`: baseline JSON Schema.
- `docs/printer-matrix.csv`: comparison matrix.
- `docs/DETECTION-AND-ONBOARDING.md`: discovery and safe auto-configuration.
- `docs/ADAPTER-ARCHITECTURE.md`: connector design and unresolved issues.
- `docs/VALIDATION-PLAN.md`: physical-lab acceptance plan.
- `examples/print-adapter-contract.ts`: TypeScript adapter contract.
- `AGENTS.md`: delegated work instructions.
- `SOURCES.md`: manufacturer source catalog and direct downloads.

## Research limitations
The kit contains the researched specifications, direct official download links and model-aware presets. It does not repackage every OEM PDF/manual: use `SOURCES.md` to download the latest revision directly from each manufacturer and comply with its license. Manufacturer documentation is not equivalent to physical validation; run the hardware validation plan before marking a preset `verified_on_hardware`.

## Status semantics
A manufacturer-published data sheet does not equal a tested driver. Profiles are candidates until an exact part number, firmware and transport are physically verified. `DO_NOT_AUTO_MATCH` and `FISCAL_PROTOCOL_AND_ROLE_REQUIRE_VENDOR_CONFIRMATION` are intentional safety gates.

## Critical corrections
- Local retailer's “Xprinter T80” is not proven to be OEM XP-T80A. The reseller lists up to 250 mm/s; OEM XP-T80A page states 200 mm/s and different interface options.
- TM-T20III/TM-m30III/TM-T88VII variants differ by SKU and interface.
- Star TSP143IV UE and X4 differ; ESC/POS is SKU-restricted.
- HKA80 has fiscal claims on HKA Panama product page and generic POS ESC/POS features in brochure. Obtain the Panama fiscal programming guide/SDK before fiscal control.
- Bluetooth profiles/UUIDs are not published for every mobile model. The agent must rely on native OS pairing or manufacturer SDK, not assume SPP/BLE.

## Use
Load `presets/index.json`, validate each profile against the schema, and expose only profiles whose status permits the exact action. For the initial pilot, use Epson TM-m30III Wi-Fi+Bluetooth (SKU C31CK50021) or T20III exact SKU, one Star exact SKU and one 3nStar unit as lab targets; do not select HKA80 fiscal as a generic receipt printer.
