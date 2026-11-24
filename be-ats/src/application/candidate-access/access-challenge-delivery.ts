export interface AccessChallengeDelivery {
  email: string;
  token: string;
  expiresAt: Date;
}

export interface AccessChallengeDeliveryPort {
  deliver(challenge: AccessChallengeDelivery): Promise<void>;
}

export function createCapturingAccessChallengeDelivery(): AccessChallengeDeliveryPort & {
  captureLast(): AccessChallengeDelivery | null;
} {
  let last: AccessChallengeDelivery | null = null;
  return {
    deliver(challenge) {
      last = { ...challenge, expiresAt: new Date(challenge.expiresAt) };
      return Promise.resolve();
    },
    captureLast() {
      return last === null
        ? null
        : { ...last, expiresAt: new Date(last.expiresAt) };
    },
  };
}

export function createLoggingAccessChallengeDelivery(
  log: (message: string, challenge: AccessChallengeDelivery) => void = (
    message,
  ) => {
    console.info(message);
  },
): AccessChallengeDeliveryPort {
  return {
    deliver(challenge) {
      log("candidate_access_challenge_issued", challenge);
      return Promise.resolve();
    },
  };
}

/** Composes capture (for demo/test OTP read-back) with console logging delivery. */
export function createCapturingAndLoggingAccessChallengeDelivery(
  log: (message: string, challenge: AccessChallengeDelivery) => void = (
    message,
  ) => {
    console.info(message);
  },
): AccessChallengeDeliveryPort & {
  captureLast(): AccessChallengeDelivery | null;
} {
  const capturing = createCapturingAccessChallengeDelivery();
  return {
    async deliver(challenge) {
      await capturing.deliver(challenge);
      log("candidate_access_challenge_issued", challenge);
    },
    captureLast() {
      return capturing.captureLast();
    },
  };
}
