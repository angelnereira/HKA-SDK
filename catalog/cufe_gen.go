package catalog

import (
	"crypto/rand"
	"fmt"
)

// --- CUFE reference utilities (DGI Ficha Técnica PAC v1.00, §6; REQUIERE homologación con vectores oficiales) ---

// GenerateB09 returns a cryptographically-random 9-digit security sequence (B09).
// B09 is NOT the invoice number and must not replace B07.
func GenerateB09() (string, error) {
	var b [9]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "", fmt.Errorf("catalog: generar B09: %w", err)
	}
	for i := range b {
		b[i] = '0' + (b[i] % 10)
	}
	return string(b[:]), nil
}

// Mod10 computes the Luhn/Mod10 check digit for a numeric decimal string.
// Reference algorithm; confirm against official DGI vectors before production use.
func Mod10(digits string) (int, error) {
	if digits == "" {
		return 0, fmt.Errorf("catalog: Mod10: empty input")
	}
	sum := 0
	double := true // rightmost digit of base is doubled (check digit would be to its right)
	for i := len(digits) - 1; i >= 0; i-- {
		c := digits[i]
		if c < '0' || c > '9' {
			return 0, fmt.Errorf("catalog: Mod10 expects digits, got %q at %d", c, i)
		}
		d := int(c - '0')
		if double {
			d *= 2
			if d > 9 {
				d -= 9
			}
		}
		sum += d
		double = !double
	}
	return (10 - (sum % 10)) % 10, nil
}

// AppendMod10 returns digits + computed Mod10 check digit.
func AppendMod10(digits string) (string, error) {
	cd, err := Mod10(digits)
	if err != nil {
		return "", err
	}
	return digits + string(rune('0'+cd)), nil
}
