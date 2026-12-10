"""RE-FIN v1.2 reference contract. SAR amounts, annual periods."""
from decimal import Decimal, ROUND_HALF_UP
def d(v):
    x=Decimal(str(v))
    if not x.is_finite(): raise ValueError("non-finite input")
    return x
def money(x): return x.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
def calculate(gross_rent, vacancy_rate, other_income, operating_expenses, capital_reserve, annual_debt_service, purchase_price):
    g,v,o,e,c,s,p=map(d,(gross_rent,vacancy_rate,other_income,operating_expenses,capital_reserve,annual_debt_service,purchase_price))
    if min(g,o,e,c,s)<0 or not 0<=v<=1 or p<=0: raise ValueError("invalid input")
    egi=g*(1-v)+o
    noi=egi-e
    return dict(currency="SAR", effective_gross_income=money(egi), noi=money(noi), capital_reserve=money(c), income_after_reserve=money(noi-c), cash_flow_before_tax=money(noi-c-s), cap_rate=noi/p, dscr=noi/s if s else None, dscr_after_reserve=(noi-c)/s if s else None)
if __name__=="__main__":
    a=calculate(1000000,.05,0,190000,19000,515830.36,10000000)
    assert a["noi"]==760000 and a["cash_flow_before_tax"]==Decimal("225169.64")
    assert a["cap_rate"]==Decimal(".076")
    assert calculate(0,1,0,0,0,0,1)["dscr"] is None
    assert calculate(0,1,0,10,0,0,1)["noi"]==-10
    for v,p in [(-1,1),(2,1),(0,0)]:
        try: calculate(1,v,0,0,0,0,p)
        except ValueError: pass
        else: raise AssertionError("invalid input accepted")
    print("RE-FIN reference checks passed")
