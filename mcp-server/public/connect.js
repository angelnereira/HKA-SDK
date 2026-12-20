(() => {
  const form = document.getElementById('credential-form');
  const status = document.getElementById('status');
  const params = new URLSearchParams(window.location.hash.slice(1));
  const enrollmentToken = params.get('token');
  // Remove the token from the visible location immediately. It is never sent in a URL/query string.
  history.replaceState(null, '', window.location.pathname);
  if (!enrollmentToken) {
    form.hidden = true;
    status.textContent = 'Enlace inválido o incompleto. Inicie una nueva conexión desde el cliente MCP.';
    return;
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    status.textContent = 'Validando conexión con HKA…';
    const data = Object.fromEntries(new FormData(form).entries());
    try {
      const response = await fetch('/v1/hka/enrollments/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-HKA-Enrollment': enrollmentToken },
        body: JSON.stringify(data),
        credentials: 'same-origin',
        cache: 'no-store'
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || result.error || 'No se pudo validar la conexión');
      form.reset();
      form.hidden = true;
      status.textContent = `Conexión validada para ${result.ruc} (${result.environment}). Puede regresar al cliente MCP.`;
    } catch (error) {
      form.reset();
      form.hidden = true;
      status.textContent = `${error.message}. Inicie una nueva conexión desde el cliente MCP.`;
    } finally {
      button.disabled = false;
    }
  });
})();
