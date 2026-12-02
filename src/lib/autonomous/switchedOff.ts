import { NextResponse } from 'next/server';

import { SWITCHED_OFF, type SwitchedOffFeature } from './switchedOffMessages';

export { SWITCHED_OFF, type SwitchedOffFeature };

/** 423 Locked: the request was understood and is allowed, but this action is off. */
export function switchedOff(feature: SwitchedOffFeature) {
  return NextResponse.json(
    { success: false, code: 'AUTOMATION_SWITCHED_OFF', error: SWITCHED_OFF[feature] },
    { status: 423 }
  );
}
