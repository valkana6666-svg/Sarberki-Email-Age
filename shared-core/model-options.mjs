// Owner 2026-12-08 („6.0 ra”): the Luna models run in the fast mode measured in the A/B test (reasoning: none),
// in all four language-model calls (chat answer, e-mail extraction, intent, translation). Other models: unchanged.
export const fastMode=model=>/^gpt-[0-9.]+-luna$/.test(String(model||''))?{reasoning:{effort:'none'}}:{};
