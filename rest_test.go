package hka

import (
	"net/http"
	"testing"
	"time"
)

func TestParseRESTExpiry(t *testing.T) {
	if got, ok := parseRESTExpiry("1735689600"); !ok || got.Unix() != 1735689600 {
		t.Fatalf("epoch seconds: ok=%v got=%v", ok, got)
	}
	if got, ok := parseRESTExpiry("1735689600000"); !ok || got.UnixMilli() != 1735689600000 {
		t.Fatalf("epoch millis: ok=%v got=%v", ok, got)
	}
	if _, ok := parseRESTExpiry(""); ok {
		t.Fatalf("empty should not parse")
	}
	if _, ok := parseRESTExpiry("not-a-date"); ok {
		t.Fatalf("invalid should not parse")
	}
}

func TestRetryAfterDelay(t *testing.T) {
	if d := retryAfterDelay("30", time.Second); d != 30*time.Second {
		t.Fatalf("seconds: %v", d)
	}
	if d := retryAfterDelay("", 31*time.Second); d != 31*time.Second {
		t.Fatalf("fallback: %v", d)
	}
	// HTTP-date in the past -> fallback
	past := time.Now().Add(-10 * time.Second).UTC().Format(http.TimeFormat)
	if d := retryAfterDelay(past, 31*time.Second); d != 31*time.Second {
		t.Fatalf("past date fallback: %v", d)
	}
}

func TestTokenCacheKeyDeterministic(t *testing.T) {
	a := tokenCacheKey(Credentials{TokenEmpresa: "E", TokenPassword: "P"})
	b := tokenCacheKey(Credentials{TokenEmpresa: "E", TokenPassword: "P"})
	c := tokenCacheKey(Credentials{TokenEmpresa: "E2", TokenPassword: "P"})
	if a != b || a == c {
		t.Fatalf("cache key mismatch: %s %s %s", a, b, c)
	}
}
