// Estilos del panel de propuestas (inyectados al montar en navegador para no romper imports en Node).
export const CSS_PROPUESTAS = `
.pr-panel {
  font-family: var(--letra);
  color: var(--tinta);
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.pr-seccion {
  background: var(--hoja);
  border: 1px solid var(--linea);
  border-radius: var(--r);
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.pr-titulo {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}
.pr-campo {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.pr-campo label {
  font-size: 13px;
  color: var(--tinta-2);
}
.pr-input,
.pr-textarea {
  width: 100%;
  min-height: var(--toque);
  padding: 10px 12px;
  border: 1px solid var(--linea);
  border-radius: var(--r);
  background: var(--hoja);
  color: var(--tinta);
  font-size: 16px;
}
.pr-textarea {
  min-height: 76px;
  resize: vertical;
  line-height: 1.45;
}
.pr-fila {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.pr-btn {
  min-height: var(--toque);
  padding: 0 14px;
  border: 1px solid var(--linea);
  border-radius: var(--r);
  background: var(--hoja);
  color: var(--tinta);
  font-size: 14px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}
.pr-btn:hover { background: var(--papel); }
.pr-fila[hidden], .pr-btn[hidden] { display: none; }
.pr-btn--acento {
  background: var(--acento);
  border-color: var(--acento);
  color: var(--sobre-acento);
}
.pr-btn--acento:hover { background: var(--acento); filter: brightness(0.94); }
.pr-btn--peligro { color: #8c261c; border-color: #dec4c1; }
.pr-btn--peligro:hover { background: #fbf1f0; }
.pr-btn--suave { background: var(--papel); }
.pr-fila > .pr-btn { flex: 1 1 auto; }

.pr-aviso {
  padding: 10px 12px;
  border-radius: var(--r);
  border: 1px solid var(--linea);
  background: var(--papel);
  font-size: 14px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.pr-aviso--error {
  border-color: #d9a8a3;
  background: #fdf3f2;
  color: #7d2018;
}
.pr-aviso--alerta {
  border-color: #e2c9a6;
  background: #fcf7ef;
  color: #6b430e;
}
.pr-aviso[hidden] { display: none; }
.pr-enlace-copia {
  width: 100%;
  margin-top: 6px;
  font-family: var(--cifras);
  font-size: 12px;
}

.pr-lista {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.pr-vacia {
  margin: 0;
  padding: 16px;
  text-align: center;
  font-size: 14px;
  color: var(--tinta-2);
  background: var(--papel);
  border-radius: var(--r);
}
.pr-item {
  border: 1px solid var(--linea);
  border-radius: var(--r);
  background: var(--hoja);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.pr-item--activa {
  border-color: var(--acento);
  background: #fdfaf7;
}
.pr-item-cab {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}
.pr-item-nombre {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  word-break: break-word;
}
.pr-item-insignia {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--acento);
  background: var(--acento-suave);
  padding: 2px 7px;
  border-radius: 999px;
  white-space: nowrap;
}
.pr-item-meta {
  font-size: 13px;
  color: var(--tinta-2);
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
}
.pr-item-notas {
  margin: 0;
  font-size: 13px;
  color: var(--tinta);
  white-space: pre-wrap;
  word-break: break-word;
  padding: 8px 10px;
  background: var(--papel);
  border-radius: var(--r);
}
.pr-renombrar {
  display: flex;
  gap: 6px;
}
.pr-renombrar .pr-input { flex: 1; }
.pr-vistas {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.pr-vista-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: var(--toque);
  max-width: 100%;
  overflow-wrap: anywhere;
  padding-left: 10px;
  border: 1px solid var(--linea);
  border-radius: 999px;
  background: var(--papel);
  font-size: 13px;
}
.pr-vista-quitar {
  min-width: var(--toque);
  min-height: var(--toque);
  border: none;
  background: transparent;
  color: var(--tinta-2);
  font-size: 16px;
  line-height: 1;
  border-radius: 50%;
}
.pr-vista-quitar:hover { background: var(--linea-2); color: var(--tinta); }
`;

export function asegurarEstilo(id, css) {
  if (typeof document === 'undefined') return;
  if (document.getElementById(id)) return;
  const style = document.createElement('style');
  style.id = id;
  style.textContent = css;
  document.head.append(style);
}
