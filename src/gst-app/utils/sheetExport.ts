/**
 * Universal Excel export helper (lazy-loads xlsx on demand)
 */
export async function exportToExcel(data: any[], filename: string) {
  try {
    const XLSX = await import('xlsx');
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    XLSX.writeFile(wb, `${filename}.xlsx`);
  } catch (err) {
    console.error('Error exporting to Excel:', err);
  }
}
