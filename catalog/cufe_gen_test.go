package catalog

import "testing"

func TestGenerateB09(t *testing.T) {
	a, err := GenerateB09()
	if err != nil { t.Fatal(err) }
	b, err := GenerateB09()
	if err != nil { t.Fatal(err) }
	if len(a) != 9 || len(b) != 9 { t.Fatalf("len: %d %d", len(a), len(b)) }
	for i := 0; i < len(a); i++ { if a[i] < '0' || a[i] > '9' { t.Fatalf("non digit: %q", a) } }
	if a == b { t.Logf("warning: two B09 equal (unlikely): %s", a) }
}

func TestMod10(t *testing.T) {
	// Luhn classic vector: 79927398713 -> check digit 3 for base 7992739871
	cd, err := Mod10("7992739871")
	if err != nil { t.Fatal(err) }
	if cd != 3 { t.Fatalf("got %d want 3", cd) }
	full, err := AppendMod10("7992739871")
	if err != nil { t.Fatal(err) }
	if full != "79927398713" { t.Fatalf("got %s", full) }
}
