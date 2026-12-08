// SPDX-FileCopyrightText: © 2026 CVS Health and/or one of its affiliates.
// SPDX-License-Identifier: Apache-2.0

export function fail(message: string): never {
  throw new Error(`Invalid auth configuration: ${message}`);
}

export function readEnv(name: string) {
  return process.env[name]?.trim() || undefined;
}

export function readList(name: string) {
  return readEnv(name)
    ?.split(',')
    .map((value) => value.trim())
    .filter(Boolean);
}

