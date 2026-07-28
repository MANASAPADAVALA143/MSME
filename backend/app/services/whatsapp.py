import httpx

from app.core.config import settings

TWILIO_BASE_URL = "https://api.twilio.com/2010-04-01"


class WhatsAppService:
    """Thin wrapper over the Twilio WhatsApp REST API. Falls back to a no-op
    (logged) send when Twilio credentials are not configured, so the app is
    usable in local/demo mode without real credentials."""

    def __init__(self) -> None:
        self.account_sid = settings.twilio_account_sid
        self.auth_token = settings.twilio_auth_token
        self.from_number = settings.twilio_whatsapp_from

    @property
    def _configured(self) -> bool:
        return bool(self.account_sid and self.auth_token)

    def _send(self, to_number: str, body: str) -> dict:
        if not self._configured:
            return {"status": "skipped", "reason": "twilio_not_configured", "to": to_number, "body": body}

        url = f"{TWILIO_BASE_URL}/Accounts/{self.account_sid}/Messages.json"
        data = {
            "From": self.from_number,
            "To": f"whatsapp:{to_number}" if not to_number.startswith("whatsapp:") else to_number,
            "Body": body,
        }
        with httpx.Client(auth=(self.account_sid, self.auth_token), timeout=15) as client:
            resp = client.post(url, data=data)
            resp.raise_for_status()
            return resp.json()

    def send_message(self, to_number: str, message: str, tenant_id=None) -> dict:
        return self._send(to_number, message)

    def send_invoice(self, to_number: str, invoice_number: str, pdf_url: str, tenant_id=None) -> dict:
        body = f"Your invoice {invoice_number} is ready. Download: {pdf_url}"
        return self._send(to_number, body)

    def send_payment_reminder(self, contact_name: str, to_number: str, invoice_number: str, amount: float, tenant_id=None) -> dict:
        body = f"Hi {contact_name}, a friendly reminder that invoice {invoice_number} for ₹{amount:.2f} is due. Please arrange payment at your earliest convenience."
        return self._send(to_number, body)

    def send_stock_alert(self, dealers: list[dict], product_name: str, tenant_id=None) -> list[dict]:
        results = []
        for dealer in dealers:
            body = f"Stock alert: {product_name} is running low. Please advise on next dispatch."
            results.append(self._send(dealer["mobile"], body))
        return results

    def send_campaign_blast(self, contacts: list[dict], message_template: str, tenant_id=None) -> list[dict]:
        results = []
        for contact in contacts:
            personalized = message_template.replace("{{name}}", contact.get("name", ""))
            results.append(self._send(contact["mobile"], personalized))
        return results

    def send_owner_alert(self, to_number: str, message: str, tenant_id=None) -> dict:
        return self._send(to_number, message)

    def send_daily_summary(self, to_number: str, summary_data: dict, tenant_id=None) -> dict:
        body = (
            f"Daily summary: {summary_data.get('orders', 0)} orders, "
            f"₹{summary_data.get('revenue', 0):.2f} revenue, "
            f"{summary_data.get('missed_calls', 0)} missed calls."
        )
        return self._send(to_number, body)


whatsapp_service = WhatsAppService()
