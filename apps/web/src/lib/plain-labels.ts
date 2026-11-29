/** Words a shop counter can read. Stored status and strategy values stay unchanged. */

export function orderStatusLabel(status: string): string {
  switch (status) {
    case 'quotation':
      return 'quote';
    case 'invoiced':
      return 'billed';
    case 'confirmed':
      return 'confirmed';
    case 'cancelled':
      return 'cancelled';
    default:
      return status;
  }
}

export function batchStrategyLabel(strategy: string): string {
  return strategy === 'NEWEST_OVERRIDE' ? 'New stock' : 'Old stock';
}
