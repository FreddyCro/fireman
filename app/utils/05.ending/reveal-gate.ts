/**
 * 導購文字的放行閘門：點火時 arm()，火球影片真的開始播時 started(token) 放行；
 * 影片在 timeoutMs 內沒開始（網路慢、播放被擋）就照樣放行，文字不會卡住不出現。
 * 往回捲離開導購時 reset()，舊的開播通知（token 對不上）和逾時都作廢。
 */
export function createRevealGate({ timeoutMs, onReveal }: { timeoutMs: number; onReveal: () => void }) {
  let token = 0;
  let armed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clear = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const reveal = () => {
    if (!armed) return;
    armed = false;
    clear();
    onReveal();
  };

  return {
    /** 點火：重新計時，回傳這次的 token */
    arm() {
      clear();
      token += 1;
      armed = true;
      timer = setTimeout(reveal, timeoutMs);
      return token;
    },
    /** 影片開始播（token 要是這次 arm 拿到的） */
    started(t: number) {
      if (t === token) reveal();
    },
    /** 離開導購：作廢這次點火 */
    reset() {
      clear();
      armed = false;
      token += 1;
    },
  };
}
