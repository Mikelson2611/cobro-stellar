export type Lang = "es" | "en";
const KEY = "cobro.lang";
export let lang: Lang = (localStorage.getItem(KEY) as Lang) || (navigator.language?.toLowerCase().startsWith("es") ? "es" : "en");
export function setLang(l: Lang) { lang = l; localStorage.setItem(KEY, l); document.documentElement.lang = l; }
document.documentElement.lang = lang;

const D = {
  navPaid: ["Cobrar", "Get paid"], navPayments: ["Mis pagos", "My payments"], navArb: ["Arbitrar", "Arbitrate"], navAbout: ["Cómo funciona", "How it works"],
  connect: ["Conectar wallet", "Connect wallet"], tryTest: ["Probar con wallet de prueba", "Try with test wallet"], testTip: ["Solo testnet: clave guardada en este navegador, fondeada por Friendbot", "Testnet only: key stored in this browser, funded by Friendbot"],
  connecting: ["Conectando", "Connecting"], funding: ["Fondeando", "Funding"], disconnect: ["Desconectar", "Disconnect"], testWallet: ["wallet de prueba", "test wallet"],
  heroA: ["Cobra en ", "Get paid in "], heroB: [" con un link.", " with a link."],
  heroP: ["Crea una factura y comparte el link o QR por WhatsApp, Instagram o email. El cliente paga desde cualquier wallet de Stellar en segundos. Activa la <b>protección al comprador</b> y el dinero espera en un escrow de Soroban hasta que el cliente confirme, o hasta que termine el plazo de revisión. Si hay problema, un árbitro de confianza decide.",
    "Create an invoice, share the link or QR on WhatsApp, Instagram or email. The buyer pays from any Stellar wallet in seconds. Turn on <b>buyer protection</b> and the money waits in a Soroban escrow until the buyer confirms — or the review window ends. If something goes wrong, a trusted arbiter decides."],
  newLink: ["Nuevo link de pago", "New payment link"], whatFor: ["¿Qué estás cobrando?", "What is it for?"], memoPh: ["ej. Curso de trading – acceso de por vida", "e.g. Trading course – lifetime access"],
  amount: ["Monto", "Amount"], asset: ["Moneda", "Asset"], escrow: ["Protección al comprador (escrow)", "Buyer protection (escrow)"], review: ["Plazo de revisión del comprador", "Buyer review window"],
  d1: ["1 día", "1 day"], d3: ["3 días", "3 days"], d7: ["7 días", "7 days"], d14: ["14 días", "14 days"],
  arbiter: ["Árbitro (opcional): dirección G… de alguien de confianza que decide si hay disputa", "Arbiter (optional): G… address of someone both trust to settle disputes"],
  expires: ["El link vence", "Link expires"], never: ["Nunca", "Never"], in24: ["En 24 horas", "In 24 hours"], in7: ["En 7 días", "In 7 days"], in30: ["En 30 días", "In 30 days"],
  create: ["Crear link", "Create link"], connectToCreate: ["Conecta una wallet para crear", "Connect a wallet to create"], creating: ["Creando", "Creating"],
  enabling: ["Activando", "Enabling"], enabledToReceive: ["activado en tu wallet para poder recibirlo", "enabled in your wallet so you can receive it"],
  badArbiter: ["La dirección del árbitro no es válida", "Arbiter address is not valid"],
  yourInvoices: ["Tus facturas", "Your invoices"], exportCsv: ["Exportar CSV", "Export CSV"], loading: ["Cargando…", "Loading…"],
  connectToSee: ["Conecta una wallet para ver las facturas que creaste.", "Connect a wallet to see invoices you created."],
  noInvoices: ["Aún no hay facturas. Crea tu primer link de pago.", "No invoices yet. Create your first payment link."],
  invoice: ["Factura", "Invoice"], created: ["creada", "created"], copy: ["Copiar link", "Copy link"], copied: ["Link copiado", "Link copied"], whatsapp: ["Enviar por WhatsApp", "Share on WhatsApp"], open: ["Abrir", "Open"], view: ["Ver", "View"],
  live: ["El link de pago está activo en Stellar", "Payment link is live on Stellar"], waPay: ["Paga", "Pay"],
  received: ["Recibido", "Received"], inEscrow: ["En escrow", "In escrow"], openLinks: ["Links abiertos", "Open links"], disputes: ["Disputas", "Disputes"],
  paidBy: ["pagado por", "paid by"], escrowTag: ["escrow", "escrow"],
  cancel: ["Cancelar", "Cancel"], refund: ["Devolver", "Refund"], claim: ["Cobrar fondos", "Claim"], release: ["Liberar fondos", "Release funds"], disputeBtn: ["Abrir disputa", "Open dispute"],
  confirmQ: ["¿Seguro?", "Are you sure?"], signing: ["Firmando", "Signing"], done: ["hecho", "done"],
  nothingExport: ["Nada que exportar aún", "Nothing to export yet"],
  loadingInv: ["Cargando factura", "Loading invoice"], ownInvoice: ["Esta es tu factura. Comparte esta página con tu cliente:", "This is your own invoice. Share this page with your customer:"],
  pay: ["Pagar", "Pay"], connectToPay: ["Conecta tu wallet para pagar", "Connect wallet to pay"], tryTestPay: ["Probar con una wallet de prueba", "Try with a test wallet"],
  expiredOn: ["Este link venció el", "This payment link expired on"],
  escrowHeld: ["Pagado el {d}. El contrato tiene los fondos en escrow.", "Paid on {d}. Funds are held in escrow by the contract."],
  windowEnds: ["El plazo de revisión termina el {d}. Después el vendedor puede cobrar.", "Buyer review window ends {d}. After that the seller can claim the funds."],
  iReceived: ["Ya lo recibí — liberar fondos", "I received it — release funds"], refundBuyer: ["Devolver al comprador", "Refund buyer"], claimFunds: ["Cobrar fondos", "Claim funds"],
  disputeHint: ["¿Algo salió mal? Abre una disputa antes de que termine el plazo y el árbitro decide.", "Something wrong? Open a dispute before the window ends and the arbiter decides."],
  disputedTxt: ["⚖️ En disputa. Los fondos están congelados hasta que el árbitro decida. El vendedor aún puede devolver y el comprador aún puede liberar.", "⚖️ In dispute. Funds are frozen until the arbiter decides. The seller can still refund and the buyer can still release."],
  resolveAs: ["Decidir como árbitro: devolver al comprador", "Resolve as arbiter: refund to buyer"], resolve: ["Resolver", "Resolve"],
  paidOn: ["✅ Pagado el {d} por {a}", "✅ Paid on {d} by {a}"], releasedTxt: ["✅ Pagado y liberado al vendedor.", "✅ Paid and released to the seller."],
  refundedTxt: ["↩️ Devuelto al comprador.", "↩️ Refunded to the buyer."], cancelledTxt: ["El vendedor canceló esta factura.", "This invoice was cancelled by the seller."],
  resolvedTxt: ["⚖️ Resuelto por el árbitro: {p}% devuelto al comprador, el resto al vendedor.", "⚖️ Resolved by the arbiter: {p}% refunded to the buyer, the rest to the seller."],
  payTo: ["Pagar a", "Pay to"], protection: ["Protección", "Protection"], escrowDays: ["🛡 Escrow · {n} días de revisión", "🛡 Escrow · {n} day review"], direct: ["Pago directo", "Direct payment"],
  arbiterL: ["Árbitro", "Arbiter"], expiresL: ["Vence", "Expires"], network: ["Red", "Network"],
  cantHold: ["Tu wallet aún no puede recibir {s}.", "Your wallet can't hold {s} yet."], enable: ["Activar {s}", "Enable {s}"],
  balance: ["Tu balance", "Your balance"], notEnough: ["— no alcanza", "— not enough"],
  swap: ["Conseguir {a} {s} con ~{x} XLM (DEX de Stellar)", "Get {a} {s} for ~{x} XLM (Stellar DEX)"], swapping: ["Cambiando", "Swapping"], swapped: ["Cambio hecho", "Swap done"],
  confirmWallet: ["Confirma en la wallet", "Confirm in wallet"], payOk: ["✅ Pago confirmado en Stellar · tx", "✅ Payment confirmed on Stellar · tx"],
  myPayments: ["Mis pagos", "My payments"], myPaymentsHint: ["Facturas que pagaste. Libera el escrow cuando recibas lo que compraste, o abre una disputa.", "Invoices you paid. Release escrowed funds once you receive what you bought, or open a dispute."],
  connectFirst: ["Conecta una wallet primero.", "Connect a wallet first."], noPayments: ["Aún no hay pagos.", "No payments yet."],
  arbTitle: ["Facturas donde eres árbitro", "Invoices you arbitrate"], arbHint: ["Cuando un comprador abre una disputa, tú decides cómo se reparte el escrow. Tu dirección:", "When a buyer opens a dispute you decide how the escrow is split. Your address:"],
  noArb: ["Nadie te ha puesto como árbitro todavía.", "Nobody has named you as arbiter yet."],
  aboutTitle: ["Cómo funciona Cobro", "How Cobro works"],
  notifOn: ["🔔 Activar avisos", "🔔 Enable alerts"], notifActive: ["🔔 Avisos activos", "🔔 Alerts on"], notifBlocked: ["Avisos bloqueados en el navegador", "Notifications are blocked in this browser"],
  ev_paid: ["💸 Pago recibido", "💸 Payment received"], ev_escrowed: ["🛡 Pago en escrow", "🛡 Payment in escrow"], ev_disputed: ["⚖️ Disputa abierta", "⚖️ Dispute opened"],
  ev_released: ["✅ Fondos liberados", "✅ Funds released"], ev_resolved: ["⚖️ Disputa resuelta", "⚖️ Dispute resolved"], isNew: ["nuevo", "new"],
};
export type Key = keyof typeof D;
export function t(k: Key, vars: Record<string, string | number> = {}): string {
  let s = D[k][lang === "es" ? 0 : 1];
  for (const [a, b] of Object.entries(vars)) s = s.replace("{" + a + "}", String(b));
  return s;
}
export function statusLabel(s: string): string {
  const es: Record<string, string> = { Open: "Abierta", Paid: "Pagada", Escrowed: "En escrow", Released: "Liberada", Refunded: "Devuelta", Cancelled: "Cancelada", Disputed: "En disputa", Resolved: "Resuelta", Expired: "Vencida" };
  return lang === "es" ? es[s] ?? s : s;
}
