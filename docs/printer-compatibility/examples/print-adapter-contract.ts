export type Transport = "usb" | "ethernet" | "wifi" | "bluetooth_classic" | "bluetooth_le" | "serial" | "os_spooler" | "ipp";
export type CommandSet = "esc_pos" | "epson_epos" | "starprnt" | "starxpand" | "cpcl" | "zpl" | "pclm" | "urf" | "pwgraster" | "pdf_spool" | "vendor_fiscal";

export interface PrinterIdentity {
  manufacturer?: string; model?: string; partNumber?: string; serialNumber?: string; firmware?: string;
  transport: Transport; address?: string; osQueueName?: string; fingerprintConfidence: number; evidence: string[];
}
export interface PrinterCapabilities {
  mediaWidthsMm: number[]; printableWidthMm?: number; printableDots?: number; dpiX?: number; dpiY?: number;
  maxSpeedMmPerSec?: number; cutter?: "none" | "partial" | "full" | "unknown"; qr: "native" | "raster" | "unknown";
  statusChannels: string[]; supportedCommandSets: CommandSet[]; supportsRaster: boolean;
}
export interface PrintJob {
  jobId: string; tenantId: string; branchId: string; sourceDocumentId: string; sourceXmlSha256: string;
  renderProfileId: string; printerProfileId: string; format: "cafe" | "custom_copy" | "pos_receipt" | "office_pdf";
  artifactSha256: string; contentType: "application/pdf" | "application/vnd.escpos" | "application/octet-stream";
  idempotencyKey: string; createdAt: string; requiresUserApproval: boolean;
}
export interface PrinterAdapter {
  discover(): Promise<PrinterIdentity[]>;
  identify(candidate: PrinterIdentity): Promise<{identity: PrinterIdentity; capabilities: PrinterCapabilities; matchedPresetId?: string}>;
  healthCheck(identity: PrinterIdentity): Promise<{online: boolean; paper?: "ok"|"low"|"out"|"unknown"; cover?: "closed"|"open"|"unknown"; errorCode?: string}>;
  testPrint(identity: PrinterIdentity, approvedByUserId: string): Promise<{jobId: string; outcome: "printed"|"failed"|"unknown"}>;
  print(identity: PrinterIdentity, job: PrintJob): Promise<{jobId: string; outcome: "accepted"|"failed"|"unknown"}>;
}
