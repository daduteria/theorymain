"""검정력 재계산 (사용자 지시 4: 참값 91.7%, 독립 표본 수와 군집 효과 반영).
정확 이항(Clopper–Pearson) 단측 95% 하한 ≥ 0.90 / 상한 ≤ 0.05 가 나올 확률.
군집 효과: 유효 표본 n_eff = n / deff (설계 효과). 사용: python power5.py <출력.json>"""
import json
import sys
from scipy.stats import beta, binom

A = 0.05


def lower(x, n):
    return 0.0 if x == 0 else beta.ppf(A, x, n - x + 1)


def upper(x, n):
    return 1.0 if x == n else beta.ppf(1 - A, x + 1, n - x)


def pow_lower(p, n, goal=0.90):
    """하한 ≥ goal이 되는 최소 x를 찾고 P(X ≥ x)"""
    lo, hi = 0, n
    while lo < hi:
        m = (lo + hi) // 2
        if lower(m, n) >= goal:
            hi = m
        else:
            lo = m + 1
    return float(binom.sf(lo - 1, n, p)) if lower(lo, n) >= goal else 0.0


def pow_upper(p, n, goal=0.05):
    lo, hi = 0, n
    while lo < hi:                      # 상한 ≤ goal 인 최대 x
        m = (lo + hi + 1) // 2
        if upper(m, n) <= goal:
            lo = m
        else:
            hi = m - 1
    return float(binom.cdf(lo, n, p)) if upper(lo, n) <= goal else 0.0


def need_n(p, f, start=50, target=0.8):
    n = start
    while f(p, n) < target and n < 200000:
        n = int(n * 1.05) + 1
    lo, hi = max(start, int(n / 1.05) - 1), n
    while lo < hi:
        m = (lo + hi) // 2
        if f(p, m) >= target:
            hi = m
        else:
            lo = m + 1
    return lo


P_AGREE, P_RISK = 0.917, 0.032       # 4차 구성 B 값 (RESULTS 4차)
ELIG_RATE, RISK_DEN_RATE = 1670 / 2000, 1431 / 2000   # X1 G1(예약 뺀 학습) 탐색 묶음 비율
DEFF = {"독립(1.0)": 1.0, "Butina 0.4 (1.05)": 1.05, "Murcko 분해형 (1.09)": 1.09, "Murcko (17)": 17.0}


def table(n_cand, label):
    ne, nr = n_cand * ELIG_RATE, n_cand * RISK_DEN_RATE
    rows = []
    for k, d in DEFF.items():
        a, r = int(ne / d), int(nr / d)
        rows.append({"set": label, "deff": k, "n_eff_agree": a, "power_agree_lb90": round(pow_lower(P_AGREE, a), 3),
                     "n_eff_risk": r, "power_risk_ub5": round(pow_upper(P_RISK, r), 3)})
    return rows


out = {"assumptions": {"p_agree": P_AGREE, "p_risk": P_RISK, "eligible_rate": ELIG_RATE, "risk_denominator_rate": RISK_DEN_RATE,
                       "alpha_one_sided": A, "method": "정확 이항(Clopper–Pearson)"},
       "need_n_independent": {"agree_lb90_power80": need_n(P_AGREE, pow_lower), "risk_ub5_power80": need_n(P_RISK, pow_upper)},
       "internal_confirm_3000": table(3000, "내부 확증 3,000"),
       "bmrb_237": table(237, "BMRB 237(자격 비율 가정 동일)"),
       "sensitivity_p": {str(p): round(pow_lower(p, int(3000 * ELIG_RATE / 1.05)), 3) for p in (0.905, 0.91, 0.917, 0.92, 0.93)}}
json.dump(out, open(sys.argv[1], "w"), ensure_ascii=False, indent=1)
print(json.dumps(out, ensure_ascii=False, indent=1))
