export interface DefaultRegistersData {
  itc: any[];
  g2b: any[];
}

const EMPTY_REGISTERS: DefaultRegistersData = { itc: [], g2b: [] };

export function getDefaultRegistersSync(): DefaultRegistersData {
  return EMPTY_REGISTERS;
}

export async function ensureDefaultRegistersLoaded(): Promise<DefaultRegistersData> {
  return EMPTY_REGISTERS;
}
