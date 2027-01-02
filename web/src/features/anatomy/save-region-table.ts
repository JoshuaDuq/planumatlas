// The region table's file, fetched with the first download.
import { ASSET_BASE } from '../../../build/site.ts';
import {
  regionTableCsv,
  regionTableFilename,
  type RegionTableScope,
} from '../../lib/core/catalog/region-table.ts';
import { AssetError } from '../../lib/core/assets/published-assets.ts';
import { REFERENCES_FILE, fetchReferenceLibrary } from '../../lib/core/panels/citations.ts';
import { downloadText } from '../../lib/ui/download.ts';

async function hcpAcknowledgement(): Promise<string> {
  try {
    return (await fetchReferenceLibrary(ASSET_BASE)).hcpAcknowledgement;
  } catch (cause) {
    throw new AssetError('asset-fetch', `Could not download ${REFERENCES_FILE}`, { cause });
  }
}

export async function saveRegionTable(shown: Omit<RegionTableScope, 'acknowledgement'>) {
  const acknowledgement = shown.atlas === 'hcp-mmp' ? await hcpAcknowledgement() : '';
  const scope = { ...shown, acknowledgement };
  downloadText(regionTableCsv(scope), regionTableFilename(scope), 'text/csv;charset=utf-8');
}
