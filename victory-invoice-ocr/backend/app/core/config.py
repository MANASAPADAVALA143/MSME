import os
from dotenv import load_dotenv

load_dotenv()


def _split_origins(raw: str) -> list[str]:
    return [o.strip() for o in raw.split(",") if o.strip()]


class Settings:
    # AWS Textract — the only OCR/extraction backend used in this app. No Anthropic/Claude
    # or any other AI API is ever called on invoice content.
    aws_region: str = os.getenv("AWS_REGION", "us-west-1")
    # Access key/secret are optional: if unset, boto3 falls back to its standard credential
    # chain (IAM role on EC2/ECS, ~/.aws/credentials, etc.) per the infra requirement.
    aws_access_key_id: str = os.getenv("AWS_ACCESS_KEY_ID", "")
    aws_secret_access_key: str = os.getenv("AWS_SECRET_ACCESS_KEY", "")
    # S3 bucket used only as a staging area for Textract's async multi-page PDF flow.
    textract_s3_bucket: str = os.getenv("TEXTRACT_S3_BUCKET", "")
    textract_poll_interval_seconds: float = float(os.getenv("TEXTRACT_POLL_INTERVAL_SECONDS", "2"))
    textract_poll_timeout_seconds: float = float(os.getenv("TEXTRACT_POLL_TIMEOUT_SECONDS", "120"))

    app_url_slug: str = os.getenv("APP_URL_SLUG", "")
    app_passcode: str = os.getenv("APP_PASSCODE", "")
    cors_origins: list[str] = _split_origins(os.getenv("CORS_ORIGINS", "http://localhost:5173"))
    file_expiry_hours: float = float(os.getenv("FILE_EXPIRY_HOURS", "48"))
    rate_limit: str = os.getenv("RATE_LIMIT", "20/hour")
    max_file_size_mb: int = 10
    allowed_content_types: set[str] = {"application/pdf", "image/jpeg", "image/jpg", "image/png"}


settings = Settings()
