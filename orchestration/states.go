// Package orchestration provides SDK-level helpers for product/UI backends:
// a 3-dimension state model (technical/fiscal/delivery) and idempotency keys.
// This package contains NO UI and NO HKA calls; it helps products orchestrate
// the SDK/gateway safely (see docs/UX_WORKFLOWS.md).
package orchestration

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"strings"
)

// TechnicalState represents internal processing state (product-side).
type TechnicalState string

const (
	TechDraft        TechnicalState = "Draft"
	TechValidating   TechnicalState = "Validating"
	TechReady        TechnicalState = "Ready"
	TechQueued       TechnicalState = "Queued"
	TechSubmitted    TechnicalState = "Submitted"
	TechUnknown      TechnicalState = "Unknown" // timeout/ambiguous: reconcile before retry
	TechTechnicalErr TechnicalState = "TechnicalError"
)

// FiscalState represents fiscal outcome reported by HKA/DGI (map from real provider values).
type FiscalState string

const (
	FiscalNotSubmitted     FiscalState = "NotSubmitted"
	FiscalPending          FiscalState = "Pending"
	FiscalAuthorized       FiscalState = "Authorized"
	FiscalRejected         FiscalState = "Rejected"
	FiscalAnnulmentPending FiscalState = "AnnulmentPending"
	FiscalAnnulled         FiscalState = "Annulled"
	FiscalUnmapped         FiscalState = "Unmapped" // provider value not mapped yet; keep raw
)

// DeliveryState represents email/delivery state (separate from fiscal).
type DeliveryState string

const (
	DeliveryNotRequested   DeliveryState = "NotRequested"
	DeliveryRequested      DeliveryState = "Requested"
	DeliveryTrackingPending DeliveryState = "TrackingPending"
	DeliveryProviderReported DeliveryState = "ProviderReported"
	DeliveryError          DeliveryState = "Error"
	DeliveryUnknown        DeliveryState = "Unknown"
)

// DocumentState groups the three dimensions. Never collapse them into one field.
type DocumentState struct {
	Technical TechnicalState `json:"technical"`
	Fiscal    FiscalState    `json:"fiscal"`
	Delivery  DeliveryState  `json:"delivery"`
	RawFiscal string         `json:"rawFiscal,omitempty"` // original provider status/code for audit
}

// NewDraft returns the initial state for a new document.
func NewDraft() DocumentState {
	return DocumentState{Technical: TechDraft, Fiscal: FiscalNotSubmitted, Delivery: DeliveryNotRequested}
}

// CanSend reports whether a document may be sent (product policy should also check idempotency).
func (s DocumentState) CanSend() bool {
	switch s.Technical {
	case TechDraft, TechReady, TechTechnicalErr:
		return s.Fiscal == FiscalNotSubmitted || s.Fiscal == FiscalRejected
	case TechUnknown:
		return false // reconcile first
	default:
		return false
	}
}

// NeedsReconciliation reports whether status must be checked before any retry.
func (s DocumentState) NeedsReconciliation() bool {
	return s.Technical == TechUnknown || s.Technical == TechSubmitted && s.Fiscal == FiscalNotSubmitted
}

// IdempotencyKey returns a stable key for a business-origin document (e.g. sale/order id).
// Use it to prevent duplicate emissions. Do NOT include secrets.
func IdempotencyKey(origin string, parts ...string) string {
	h := sha256.New()
	fmt.Fprintln(h, "hka-idem-v1")
	fmt.Fprintln(h, strings.TrimSpace(origin))
	for _, p := range parts {
		fmt.Fprintln(h, strings.TrimSpace(p))
	}
	return hex.EncodeToString(h.Sum(nil))[:32]
}
