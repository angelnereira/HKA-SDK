package fiscaledge

import (
	"encoding/json"
	"path/filepath"
	"testing"
)

func TestOutboxAppendListPending(t *testing.T) {
	p := filepath.Join(t.TempDir(), "outbox.jsonl")
	o := NewOutbox(p)
	doc := json.RawMessage(`{"tipo":"01","numero":1}`)
	if err := o.Append(Package{DocumentJSON: doc, TipoEmision: "04", State: StatePendingLocal}); err != nil { t.Fatal(err) }
	if err := o.Append(Package{DocumentJSON: doc, TipoEmision: "04", State: StateAuthorized}); err != nil { t.Fatal(err) }
	all, err := o.List()
	if err != nil { t.Fatal(err) }
	if len(all) != 2 { t.Fatalf("got %d", len(all)) }
	pending, err := o.Pending()
	if err != nil { t.Fatal(err) }
	if len(pending) != 1 { t.Fatalf("pending got %d", len(pending)) }
	if pending[0].ID == "" || pending[0].Hash == "" { t.Fatalf("missing id/hash: %+v", pending[0]) }
}
