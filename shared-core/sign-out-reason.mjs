// Owner 2026-12-03 („ne csak fél óráig”): the server's sign-out reason is shown to the operator, so an early sign-out
// can be traced. Only fixed category codes from operator-cookie-session; no token or personal data.
const SIGN_OUT_REASON=Object.freeze({SESSION_IDLE:'4 óra tétlenség',SESSION_EXPIRED:'7 napos lejárat',
 AUTH_REFRESH_REJECTED:'a belépés megújítását a hitelesítő szolgáltatás elutasította',AUTH_REQUIRED:'nincs érvényes belépés ezen a böngészőn'});
export function signOutReason(error){const r=SIGN_OUT_REASON[error?.reason];return r?' (Oka: '+r+'.)':'';}
