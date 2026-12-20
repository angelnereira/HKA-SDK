package orchestration

import "testing"

func TestNewDraft(t *testing.T) {
	s := NewDraft()
	if s.Technical != TechDraft || s.Fiscal != FiscalNotSubmitted || s.Delivery != DeliveryNotRequested {
		t.Fatalf("unexpected draft: %+v", s)
	}
	if !s.CanSend() {
		t.Fatal("draft should be sendable")
	}
}

func TestUnknownNeedsReconciliation(t *testing.T) {
	s := DocumentState{Technical: TechUnknown, Fiscal: FiscalNotSubmitted}
	if s.CanSend() {
		t.Fatal("unknown must not be resent blindly")
	}
	if !s.NeedsReconciliation() {
		t.Fatal("unknown must reconcile")
	}
}

func TestIdempotencyKeyStable(t *testing.T) {
	a := IdempotencyKey("sale", "POS-1", "2026-12-20", "0000123")
	b := IdempotencyKey("sale", "POS-1", "2026-12-20", "0000123")
	c := IdempotencyKey("sale", "POS-1", "2026-12-20", "0000124")
	if a != b || a == c {
		t.Fatalf("expected stable and distinct keys: %s %s %s", a, b, c)
	}
	if len(a) != 32 {
		t.Fatalf("expected 32 chars, got %d", len(a))
	}
}
