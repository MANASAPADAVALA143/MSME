from fastapi import APIRouter, Depends

from app.core.security import verify_passcode, verify_slug
from app.services import ceo_kpis

router = APIRouter(
    prefix="/api/{slug}/ceo",
    dependencies=[Depends(verify_slug), Depends(verify_passcode)],
)


@router.get("/category-kpis")
def get_category_kpis(slug: str, property: str | None = None, entity: str | None = None):
    return ceo_kpis.category_kpis(property_name=property, entity=entity)


@router.get("/breakdown")
def get_breakdown(slug: str, property: str | None = None, entity: str | None = None):
    return ceo_kpis.breakdown_matrices(property_name=property, entity=entity)


@router.get("/overview")
def get_overview(slug: str, property: str | None = None, entity: str | None = None):
    return ceo_kpis.ceo_overview(property_name=property, entity=entity)


@router.get("/expense-breakdown")
def get_expense_breakdown(slug: str, property: str | None = None, entity: str | None = None):
    return ceo_kpis.expense_breakdown(property_name=property, entity=entity)


@router.get("/function-entity-matrix")
def get_function_entity_matrix(slug: str, property: str | None = None, entity: str | None = None):
    return ceo_kpis.function_entity_matrix(property_name=property, entity=entity)


@router.get("/function-entity-matrix-excl-cc-bank")
def get_function_entity_matrix_excl_cc_bank(slug: str, property: str | None = None, entity: str | None = None):
    return ceo_kpis.function_entity_matrix(
        property_name=property, entity=entity,
        exclude_categories={"Credit Card Payments", "Bank Transfers / Fees"},
    )


@router.get("/category-function-breakdown")
def get_category_function_breakdown(slug: str, property: str | None = None, entity: str | None = None):
    return ceo_kpis.category_function_breakdown(property_name=property, entity=entity)


@router.get("/income-statement")
def get_income_statement(slug: str, property: str | None = None, entity: str | None = None):
    return ceo_kpis.income_statement(property_name=property, entity=entity)
