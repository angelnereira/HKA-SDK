# Discovery, fingerprinting and zero-configuration onboarding

## Goal
Detect a printer, identify its exact model/part/interface, select a preset and run one approved test print. Never guess a SKU from a family name.

## Ordered discovery
1. **OS enumeration**: Windows device interfaces + printer queues; Linux CUPS/udev; macOS CorePrint/IOKit; Android USB Host/Bluetooth permissions; iOS only manufacturer SDK/AirPrint paths.
2. **USB**: record VID/PID, manufacturer/product strings, serial number, USB interface class/subclass/protocol and IEEE-1284 Device ID where available. VID/PID allowlists remain empty until captured from verified physical units or published by OEM.
3. **LAN/Wi-Fi**: passive mDNS/DNS-SD and IPP discovery; optional user-approved scan limited to the current LAN/CIDR; read-only SNMP Printer-MIB and HTTP/Web Config only where documented. Do not assume raw TCP 9100 or any fixed port until confirmed.
4. **Bluetooth**: enumerate OS-paired devices and manufacturer advertisements; differentiate Classic SPP from BLE/GATT. Pairing is an OS-controlled user step. Do not imply browser Web Bluetooth can connect to all Classic SPP devices.
5. **Fingerprint**: model string + part number + serial + firmware + transport + vendor protocol/driver evidence. Score candidate presets; any SKU/interface ambiguity results in `needs_confirmation`, not auto-selection.
6. **Capability probe**: only documented read-only status requests. Do not send destructive configuration commands.
7. **Test print**: generate a small non-fiscal test slip, obtain explicit approval, submit once, observe job/device status. Never use a real fiscal document as first test.
8. **Persist**: store tenant/branch ownership, printer identity, preset ID, transport binding, effective media width, last status and calibration.

## Safe auto-configuration
- Apply only non-destructive app-side settings: renderer width, font profile, density range, feed/cut policy after confirmation.
- Do not silently change printer NVRAM, network address, Bluetooth security mode, paper width DIP switches or firmware.
- If manufacturer utility is required, deep-link/open it and guide the user; do not simulate its proprietary setup protocol.
- For network devices, request user authorization and display IP/MAC/serial before binding.

## Local Print Agent
The browser cannot reliably enumerate local USB, serial, raw Bluetooth and OS print queues across all platforms. Install a signed local Print Agent (Rust or equivalent) that exposes an authenticated loopback API to the web app and uses native OS APIs. Bind only to loopback, validate browser Origin, use per-install pairing tokens, CSRF protection, short-lived session tokens, allowlisted origins and no unauthenticated arbitrary TCP/USB forwarding. For remote web apps, the agent should establish an outbound authenticated channel to the tenant backend rather than expose a public listening port.

## Mobile
- Android: native USB Host and vendor SDK or confirmed Bluetooth transport.
- iOS: AirPrint / manufacturer SDK (Epson ePOS SDK, Star SDK) where available. Do not assume generic Bluetooth Classic serial support.
- PWA only: preview, selection, job status; delegate transport to native print agent/bridge.
