import httpx

from app.core.config import settings

VAPI_BASE_URL = "https://api.vapi.ai"


class VapiService:
    """Wrapper over the VAPI voice-agent REST API. No-ops when unconfigured."""

    def __init__(self) -> None:
        self.api_key = settings.vapi_api_key

    @property
    def _configured(self) -> bool:
        return bool(self.api_key)

    def update_assistant(self, assistant_id: str, first_message: str, system_prompt: str) -> dict:
        if not self._configured:
            return {"status": "skipped", "reason": "vapi_not_configured"}
        url = f"{VAPI_BASE_URL}/assistant/{assistant_id}"
        headers = {"Authorization": f"Bearer {self.api_key}"}
        payload = {
            "firstMessage": first_message,
            "model": {"messages": [{"role": "system", "content": system_prompt}]},
        }
        with httpx.Client(headers=headers, timeout=15) as client:
            resp = client.patch(url, json=payload)
            resp.raise_for_status()
            return resp.json()

    def trigger_test_call(self, assistant_id: str, phone_number: str) -> dict:
        if not self._configured:
            return {"status": "skipped", "reason": "vapi_not_configured"}
        url = f"{VAPI_BASE_URL}/call"
        headers = {"Authorization": f"Bearer {self.api_key}"}
        payload = {"assistantId": assistant_id, "customer": {"number": phone_number}}
        with httpx.Client(headers=headers, timeout=15) as client:
            resp = client.post(url, json=payload)
            resp.raise_for_status()
            return resp.json()


vapi_service = VapiService()
