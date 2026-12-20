# Adapter architecture and preset policy

## Connector families
- `OsSpoolerConnector`: PDF or raster via Windows spooler, CUPS, macOS printer queue; default for laser and office printers.
- `IppConnector`: IPP/AirPrint/Mopria where supported, with capability negotiation.
- `RawEscPosConnector`: only for a confirmed model/transport/command-set; status commands are model-aware.
- `EpsonEposConnector`: ePOS-Print XML/ePOS SDK for supported Epson models; HTTP/ePOS path is model/firmware-specific.
- `StarConnector`: StarXpand/StarPRNT/WebPRNT/CloudPRNT; ESC/POS only for part numbers explicitly supporting it.
- `VendorMobileSdkConnector`: 3nStar and Xprinter proprietary Windows/Linux/Android/iOS SDKs.
- `FiscalDeviceConnector`: dedicated, vendor-authorized driver/API only. No raw ESC/POS fallback.

## Renderer output
`DocumentModel -> RenderProfile -> PrintArtifact -> PrintJob -> Connector`. Renderer must not know USB/Bluetooth details. Connector must not alter tax data.

## Preset fields
`mediaWidth`, `printableWidth`, `dots`, `dpi`, `maxSpeed`, `commandSet`, `cutter`, `statusQueries`, `transports`, `osSupport`, `partNumber`, `firmwareRange`, `driver/SDK`, `sourceEvidence`, `unknowns`, `needsPhysicalValidation`.

## Confidence statuses
- `manufacturer_spec_confirmed`: manufacturer provides data; still lab test exact SKU/firmware.
- `manufacturer_candidate`: family data exists but exact SKU/interface not validated.
- `retailer_alias_unverified`: never auto-match.
- `fiscal_protocol_blocked`: vendor-specific fiscal protocol/approval required.

## Important profile findings
- **Xprinter T80 reseller alias** and **XP-T80A OEM model** must remain separate. A Panama retailer page lists “T80” at up to 250 mm/s. The OEM XP-T80A page specifies 200 mm/s, 72 mm width, 203 dpi, and SKU-dependent interface combinations.
- **Epson TM-T20III** has serial+USB and Ethernet+USB variants; no Bluetooth.
- **Epson TM-m30III** has standard and Wi-Fi+Bluetooth SKUs. Bluetooth dual-mode is model-dependent, one active connection at a time; BLE throughput can cause intermittent graphic printing.
- **Epson TM-T88VII** built-in interfaces vary by model. Technical reference gives 180 dpi, 72.2 mm/512 dots at 80 mm, 50.8 mm/360 dots at 58 mm, maximum 500 mm/s (80mm) and 450 mm/s (58mm).
- **Star TSP143IV UE vs X4**: UE is USB/LAN; X4 adds WLAN and Bluetooth. ESC/POS is only for specific part numbers and is not compatible with every Star utility/SDK.
- **3nStar PPT305BT** is mobile receipt/label printer; 70 mm/s, 203 dpi, max print width 72 mm, USB+Bluetooth; do not assume Bluetooth protocol without vendor SDK/manual.
- **HKA80**: Panama product page describes a fiscal printer with fiscal memory and audit memory; public brochure lists ESC/POS and POS printer features. Treat fiscal control protocol as blocked pending HKA-approved programming manual/SDK.
