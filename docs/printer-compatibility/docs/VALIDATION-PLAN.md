# Device lab and acceptance validation plan

## Required physical test matrix
For every exact part number and firmware: USB, Ethernet, Wi-Fi, Bluetooth where physically present; Windows 11, supported Linux/CUPS, Android version, iOS version where vendor SDK documents support. Record exact VID/PID, USB class, IEEE1284 ID, serial, firmware, MAC, advertised Bluetooth name/UUID, port/protocol and paper guide configuration.

## Test cards
1. Discovery: exact model and part-number match, no false family match.
2. Status: online/offline, paper present/out, cover open, cutter error, low battery where available.
3. Media geometry: calibrate 80/58/40 mm and actual printable dots; measure with ruler and raster test.
4. Spanish text: áéíóú ñ Ñ, symbols, long business names, RUC, addresses, line wraps.
5. QR: print official verification QR at required physical minimum size; scan from phone at normal and low-light conditions; verify quiet-zone and decoding.
6. Long document: many lines, long descriptions, taxes, discounts, multiple pages/segments, feed and cutter.
7. Graphics: logo, barcode, QR, dense raster and thermal head heat duty.
8. Recovery: cable disconnect, Bluetooth lost, network change, out of paper mid-job. Mark `unknown` when physical print outcome is ambiguous; don't auto-resend.
9. Tenant isolation: one tenant cannot list, select or print to another tenant's devices.
10. Regression: hash of original XML unchanged; artifact provenance map; no fiscal content dropped.

## Important QR rule
Do not shrink QR below the required CAFE minimum size. The renderer must validate the physical width in millimeters and the available dot pitch. If the selected 58 mm printer cannot render all mandatory content and QR at legible/legal size, block CAFE profile and offer 80 mm or A4. A supplementary commercial receipt may be printed only when clearly labeled and must not replace the CAFE.

## Exactly-once limitation
A printer typically does not give a transactional acknowledgement that paper physically exited exactly once. Track `queued -> sent -> device_acknowledged -> outcome_confirmed` and preserve `unknown` when connection fails after bytes are sent. Never automatically submit a duplicate print when the physical outcome is unknown; offer an explicit reprint with an audit reason. Printing is not re-emission to HKA.
