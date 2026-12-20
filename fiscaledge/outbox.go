package fiscaledge

import (
	"bufio"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"
)

// PackageState is the local lifecycle for a contingency fiscal package.
// Fiscal authorization remains separate (PAC/DGI).
type PackageState string

const (
	StatePendingLocal     PackageState = "PendingLocal"     // generado localmente, no transmitido
	StatePendingTransmit  PackageState = "PendingTransmit"  // listo para transmitir al PAC
	StateTransmitted      PackageState = "Transmitted"      // enviado, esperando resultado definitivo
	StateAuthorized       PackageState = "Authorized"       // autorizado por PAC/DGI
	StateRejected         PackageState = "Rejected"         // rechazado (requiere acción)
	StateUnknown          PackageState = "Unknown"          // timeout/ambigüedad: reconciliar antes de reenviar
)

// Package is a durable local record for one fiscal document (contingency/offline-first).
type Package struct {
	ID             string          `json:"id"`                       // stable local id (hash)
	CUFE           string          `json:"cufe,omitempty"`           // when known
	Numero         string          `json:"numero,omitempty"`
	Punto          string          `json:"punto,omitempty"`
	Sucursal       string          `json:"sucursal,omitempty"`
	TipoDocumento  string          `json:"tipoDocumento,omitempty"`
	TipoEmision    string          `json:"tipoEmision,omitempty"`
	CreatedAt      time.Time       `json:"createdAt"`
	ContingencyStart string        `json:"contingencyStart,omitempty"`
	State          PackageState    `json:"state"`
	Attempts       int             `json:"attempts"`
	LastError      string          `json:"lastError,omitempty"`
	DocumentJSON   json.RawMessage `json:"documentJson,omitempty"`   // full document payload
	XMLSignedB64   string          `json:"xmlSignedB64,omitempty"`  // immutable once set
	Hash           string          `json:"hash"`                     // sha256 of documentJson
}

// Outbox is a simple JSONL append-only local queue (durable enough for single-process edge use).
type Outbox struct {
	mu   sync.Mutex
	path string
}

func NewOutbox(path string) *Outbox { return &Outbox{path: path} }

func (o *Outbox) Append(p Package) error {
	o.mu.Lock(); defer o.mu.Unlock()
	if p.ID == "" { p.ID = NewPackageID(p.DocumentJSON) }
	if p.Hash == "" { p.Hash = hashBytes(p.DocumentJSON) }
	if p.CreatedAt.IsZero() { p.CreatedAt = time.Now().UTC() }
	if p.State == "" { p.State = StatePendingLocal }
	if err := os.MkdirAll(filepath.Dir(o.path), 0o755); err != nil { return err }
	f, err := os.OpenFile(o.path, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
	if err != nil { return err }
	defer f.Close()
	enc := json.NewEncoder(f)
	return enc.Encode(p)
}

func (o *Outbox) List() ([]Package, error) {
	o.mu.Lock(); defer o.mu.Unlock()
	f, err := os.Open(o.path)
	if errors.Is(err, os.ErrNotExist) { return nil, nil }
	if err != nil { return nil, err }
	defer f.Close()
	var out []Package
	sc := bufio.NewScanner(f)
	sc.Buffer(make([]byte, 64*1024), 10*1024*1024)
	for sc.Scan() {
		line := sc.Bytes()
		if len(line) == 0 { continue }
		var p Package
		if err := json.Unmarshal(line, &p); err != nil { return nil, fmt.Errorf("outbox: línea inválida: %w", err) }
		out = append(out, p)
	}
	return out, sc.Err()
}

// Pending returns packages not yet authorized.
func (o *Outbox) Pending() ([]Package, error) {
	all, err := o.List()
	if err != nil { return nil, err }
	var out []Package
	for _, p := range all {
		switch p.State {
		case StateAuthorized, StateRejected:
		default:
			out = append(out, p)
		}
	}
	return out, nil
}

func NewPackageID(doc json.RawMessage) string { return hashBytes(doc)[:32] }

func hashBytes(b []byte) string { h := sha256.Sum256(b); return hex.EncodeToString(h[:]) }
