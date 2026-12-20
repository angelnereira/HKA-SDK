package fiscaledge

import (
	"fmt"
	"strings"

	"github.com/angelnereira/hka-sdk/types"
)

// BuildRFEBody builds the inner rFE XML body (DGI format) from a DocumentoElectronico.
// It does NOT sign the XML and does NOT generate QR/CAFE. Those require cert + DGI QR secret.
// Structure based on real authorized XML observed from HKA/DGI (rFE xmlns http://dgi-fep.mef.gob.pa).
func BuildRFEBody(doc *types.DocumentoElectronico, cufe string, seg string) string {
	dt := doc.DatosTransaccion
	cl := dt.Cliente
	var b strings.Builder
	b.WriteString(`<rFE xmlns="http://dgi-fep.mef.gob.pa">`)
	b.WriteString(`<dVerForm>1.00</dVerForm>`)
	b.WriteString(tag("dId", cufe))
	b.WriteString(`<gDGen>`)
	b.WriteString(tag("iAmb", "1")) // 1=prod, 2=pruebas; caller should set appropriately
	b.WriteString(tag("iTpEmis", string(dt.TipoEmision)))
	b.WriteString(tag("iDoc", string(dt.TipoDocumento)))
	b.WriteString(tag("dNroDF", doc.DatosTransaccion.NumeroDocumentoFiscal))
	b.WriteString(tag("dPtoFacDF", doc.DatosTransaccion.PuntoFacturacionFiscal))
	b.WriteString(tag("dSeg", seg))
	b.WriteString(tag("dFechaEm", dt.FechaEmision))
	b.WriteString(tag("iNatOp", string(dt.NaturalezaOperacion)))
	b.WriteString(tag("iTipoOp", string(dt.TipoOperacion)))
	b.WriteString(tag("iDest", string(dt.DestinoOperacion)))
	b.WriteString(tag("iFormCAFE", string(dt.FormatoCAFE)))
	b.WriteString(tag("iEntCAFE", string(dt.EntregaCAFE)))
	b.WriteString(tag("dEnvFE", string(dt.EnvioContenedor)))
	b.WriteString(tag("iProGen", dt.ProcesoGeneracion))
	b.WriteString(tag("iTipoTranVenta", string(dt.TipoVenta)))
	if dt.InformacionInteres != "" { b.WriteString(tag("dInfEmFE", escape(dt.InformacionInteres))) }
	// Emisor: minimal placeholder; real values come from cert/profile
	b.WriteString(`<gEmis>`)
	b.WriteString(`<gRucEmi>` + tag("dTipoRuc", string(cl.TipoContribuyente)) + tag("dRuc", "") + tag("dDV", "") + `</gRucEmi>`)
	b.WriteString(tag("dNombEm", ""))
	b.WriteString(tag("dSucEm", doc.CodigoSucursalEmisor))
	b.WriteString(`</gEmis>`)
	// Receptor
	b.WriteString(`<gDatRec>`)
	b.WriteString(tag("iTipoRec", string(cl.TipoClienteFE)))
	if cl.NumeroRUC != "" || cl.DigitoVerificadorRUC != "" {
		b.WriteString(`<gRucRec>` + tag("dTipoRuc", string(cl.TipoContribuyente)) + tag("dRuc", cl.NumeroRUC) + tag("dDV", cl.DigitoVerificadorRUC) + `</gRucRec>`)
	}
	b.WriteString(tag("dNombRec", escape(cl.RazonSocial)))
	if cl.Direccion != "" { b.WriteString(tag("dDirecRec", escape(cl.Direccion))) }
	if cl.CodigoUbicacion != "" || cl.Provincia != "" {
		b.WriteString(`<gUbiRec>`)
		if cl.CodigoUbicacion != "" { b.WriteString(tag("dCodUbi", cl.CodigoUbicacion)) }
		if cl.Corregimiento != "" { b.WriteString(tag("dCorreg", escape(cl.Corregimiento))) }
		if cl.Distrito != "" { b.WriteString(tag("dDistr", escape(cl.Distrito))) }
		if cl.Provincia != "" { b.WriteString(tag("dProv", escape(cl.Provincia))) }
		b.WriteString(`</gUbiRec>`)
	}
	if cl.Pais != "" { b.WriteString(tag("cPaisRec", string(cl.Pais))) }
	b.WriteString(`</gDatRec>`)
	// Contingencia
	if dt.TipoEmision == types.EmisionAUPContingencia || dt.TipoEmision == types.EmisionAUPosteriorCont {
		b.WriteString(`<gConting>`)
		b.WriteString(tag("dFechaCont", dt.FechaInicioContingencia))
		b.WriteString(tag("dMotCont", escape(dt.MotivoContingencia)))
		b.WriteString(`</gConting>`)
	}
	b.WriteString(`</gDGen>`)
	// Items
	for i, it := range doc.ListaItems {
		b.WriteString(`<gItem>`)
		b.WriteString(tag("dSecItem", fmt.Sprintf("%d", i+1)))
		b.WriteString(tag("dDescProd", escape(it.Descripcion)))
		b.WriteString(tag("dCantCodInt", it.Cantidad))
		b.WriteString(`<gPrecios>`)
		b.WriteString(tag("dPrUnit", it.PrecioUnitario))
		b.WriteString(tag("dPrUnitDesc", it.PrecioUnitarioDescuento))
		b.WriteString(tag("dPrItem", it.PrecioItem))
		b.WriteString(tag("dValTotItem", it.ValorTotal))
		b.WriteString(`</gPrecios>`)
		b.WriteString(`<gITBMSItem>`)
		b.WriteString(tag("dTasaITBMS", string(it.TasaITBMS)))
		b.WriteString(tag("dValITBMS", it.ValorITBMS))
		b.WriteString(`</gITBMSItem>`)
		b.WriteString(`</gItem>`)
	}
	// Totals
	tot := doc.TotalesSubTotales
	b.WriteString(`<gTot>`)
	b.WriteString(tag("dTotNeto", tot.TotalPrecioNeto))
	b.WriteString(tag("dTotITBMS", tot.TotalITBMS))
	b.WriteString(tag("dTotGravado", tot.TotalMontoGravado))
	b.WriteString(tag("dTotDesc", tot.TotalDescuento))
	b.WriteString(tag("dTotAcar", tot.TotalAcarreoCobrado))
	b.WriteString(tag("dTotSeg", tot.ValorSeguroCobrado))
	b.WriteString(tag("dVTot", tot.TotalFactura))
	b.WriteString(tag("dTotRec", tot.TotalValorRecibido))
	b.WriteString(tag("dVuelto", tot.Vuelto))
	b.WriteString(tag("iPzPag", string(tot.TiempoPago)))
	b.WriteString(tag("dNroItems", fmt.Sprintf("%d", tot.NroItems)))
	b.WriteString(tag("dVTotItems", tot.TotalTodosItems))
	for _, fp := range tot.ListaFormaPago {
		b.WriteString(`<gFormaPago>`)
		b.WriteString(tag("iFormaPago", string(fp.FormaPagoFact)))
		b.WriteString(tag("dVlrCuota", fp.ValorCuotaPagada))
		b.WriteString(`</gFormaPago>`)
	}
	b.WriteString(`</gTot>`)
	b.WriteString(`</rFE>`)
	return b.String()
}

func tag(name, value string) string { return "<" + name + ">" + value + "</" + name + ">" }
func escape(s string) string { r := strings.NewReplacer("&","&amp;","<","&lt;",">","&gt;","\"","&quot;","'","&apos;"); return r.Replace(s) }
