// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

import { LOCAL_IDENTITY_MODES } from 'shared-types';

import getApiConfig from './getApiConfig';

// Read before render so write controls never flash enabled. Failing open is safe: the API refuses the writes.
async function getIdentityModes() {
  try {
    return (await getApiConfig()).modes;
  } catch {
    return LOCAL_IDENTITY_MODES;
  }
}

export default getIdentityModes;
