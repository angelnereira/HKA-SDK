package soap

import (
	"strconv"
	"strings"

	"github.com/angelnereira/hka-sdk/internal"
)

const nsSerModelURILista = "http://schemas.datacontract.org/2004/07/Services.Model"

// BuildListaDocumentosEnvelope constructs SOAP XML for ListaDocumentos().
// Shape based on public HKA docs; confirm field names with official WSDL/Postman.
func BuildListaDocumentosEnvelope(tokenEmpresa, tokenPassword string, codigoSucursal, ptoFacturacion, tipoDocumento, fechaInicio, fechaFin string, paginaActual int) string {
	var sb strings.Builder
	sb.WriteString(`<?xml version="1.0" encoding="utf-8"?>`)
	sb.WriteString(`<soapenv:Envelope xmlns:soapenv="` + nsEnvURI + `" xmlns:tem="` + nsTemURI + `" xmlns:ser="` + nsSerModelURILista + `">`)
	sb.WriteString(`<soapenv:Header/>`)
	sb.WriteString(`<soapenv:Body>`)
	sb.WriteString(`<tem:ListaDocumentos>`)
	internal.Tag(&sb, nsTem, "tokenEmpresa", tokenEmpresa)
	internal.Tag(&sb, nsTem, "tokenPassword", tokenPassword)
	internal.Open(&sb, nsTem, "datosConsulta")
	if codigoSucursal != "" {
		internal.Tag(&sb, nsSer, "codigoSucursal", codigoSucursal)
	}
	if ptoFacturacion != "" {
		internal.Tag(&sb, nsSer, "ptoFacturacion", ptoFacturacion)
	}
	if tipoDocumento != "" {
		internal.Tag(&sb, nsSer, "tipoDocumento", tipoDocumento)
	}
	if fechaInicio != "" {
		internal.Tag(&sb, nsSer, "fechaInicio", fechaInicio)
	}
	if fechaFin != "" {
		internal.Tag(&sb, nsSer, "fechaFin", fechaFin)
	}
	if paginaActual > 0 {
		internal.Tag(&sb, nsSer, "paginaActual", strconv.Itoa(paginaActual))
	}
	internal.Close(&sb, nsTem, "datosConsulta")
	sb.WriteString(`</tem:ListaDocumentos>`)
	sb.WriteString(`</soapenv:Body>`)
	sb.WriteString(`</soapenv:Envelope>`)
	return sb.String()
}
