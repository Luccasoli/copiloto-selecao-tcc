/** Synchronous gate so React `busy` state cannot race double-submits. */
export type InFlightGate = {
  tryBegin: () => boolean;
  end: () => void;
};

export function createInFlightGate(): InFlightGate {
  let inFlight = false;
  return {
    tryBegin() {
      if (inFlight) return false;
      inFlight = true;
      return true;
    },
    end() {
      inFlight = false;
    },
  };
}
