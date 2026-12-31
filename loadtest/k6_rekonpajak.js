import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  stages: [
    { duration: "15s", target: 25 },
    { duration: "30s", target: 50 },
    { duration: "20s", target: 100 },
    { duration: "15s", target: 0 },
  ],
  thresholds: {
    http_req_duration: ["p(95)<300"],
    http_req_failed: ["rate<0.01"],
  },
};

const BASE_URL = __ENV.API_BASE_URL || "http://127.0.0.1:8000";

export default function () {
  const payload = JSON.stringify({
    year: 2026,
    taxpayer_type: "OP",
    monthly_turnovers: [
      45000000, 48000000, 52000000, 50000000, 55000000, 60000000,
      58000000, 62000000, 64000000, 50000000, 55000000, 70000000,
    ],
  });

  const simRes = http.post(`${BASE_URL}/api/v1/tax/simulate`, payload, {
    headers: { "Content-Type": "application/json" },
  });
  check(simRes, {
    "tax simulate 200": (r) => r.status === 200,
    "tax simulate has billing code": (r) => r.json("billing_code") === "411128-420",
  });

  const tbRes = http.get(`${BASE_URL}/api/v1/ledger/reports/trial-balance`);
  check(tbRes, {
    "trial balance 200": (r) => r.status === 200,
    "trial balance balanced": (r) => r.json("is_balanced") === true,
  });

  sleep(0.5);
}
