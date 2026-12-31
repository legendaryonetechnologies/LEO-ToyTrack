import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  LayoutGrid,
  Table2,
  Download,
  Upload,
  Archive,
  RotateCcw,
  Edit3,
  Copy,
  Blocks,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { hasPermission } from '../lib/permissions';
import { getBranchRetailStock } from '../lib/calculations';
import { formatCurrencyCompact, formatDateTime } from '../lib/utils';
import { exportRowsToCsv, exportRowsToExcel, parseSpreadsheetFile } from '../lib/exporters';
import { skuSchema } from '../lib/validation';
import type { ToyAsset, ToyCategory, ToySku } from '../types/domain';
import { PageHeader, RecordTimeline, StatusBadge } from '../components/shared/SharedWidgets';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  Select,
  SlideOver,
  Textarea,
} from '../components/ui/primitives';

export function CataloguePage() {
  const [params] = useSearchParams();
  const {
    data,
    activeRole,
    activeBranchId,
    upsertSku,
    createAsset,
    updateAsset,
    toggleArchiveAsset,
    pushToast,
  } = useAppStore();

  const canCreate = hasPermission(activeRole, 'catalogue', 'create');
  const canEdit = hasPermission(activeRole, 'catalogue', 'edit');
  const canArchive = hasPermission(activeRole, 'catalogue', 'archive');
  const canExport = hasPermission(activeRole, 'catalogue', 'export');

  const [tab, setTab] = useState<'skus' | 'assets'>(params.get('tab') === 'assets' ? 'assets' : 'skus');
  const [viewMode, setViewMode] = useState<'gallery' | 'table'>('gallery');
  const [search, setSearch] = useState(params.get('search') ?? '');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [ageLabelFilter, setAgeLabelFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // SKU Modal state
  const [skuModalOpen, setSkuModalOpen] = useState(false);
  const [editingSku, setEditingSku] = useState<ToySku | null>(null);
  const [skuForm, setSkuForm] = useState({
    sku: '',
    name: '',
    category: 'Building Sets' as ToyCategory,
    manufacturerAgeLabel: '3+ yrs (Mfr)',
    variant: 'Standard',
    brandLabel: '',
    description: '',
    photoUrl: '',
    retailPrice: 999,
    rentalRatePerWeek: 150,
    replacementValue: 900,
    reorderLevel: 3,
  });
  const [skuErrors, setSkuErrors] = useState<Record<string, string>>({});

  // Asset Modal state
  const [assetModalOpen, setAssetModalOpen] = useState(false);
  const [assetForm, setAssetForm] = useState({
    skuId: data.skus[0]?.id ?? '',
    branchId: activeBranchId === 'all' ? data.branches[0]?.id ?? 'BR-ADY' : activeBranchId,
    conditionSummary: 'Like New' as ToyAsset['conditionSummary'],
    notes: '',
  });

  // Detail SlideOver
  const [selectedSku, setSelectedSku] = useState<ToySku | null>(null);
  const [selectedAsset, setSelectedAsset] = useState<ToyAsset | null>(null);

  // CSV Import Modal
  const [importOpen, setImportOpen] = useState(false);
  const [importPreview, setImportPreview] = useState<Array<Record<string, string>>>([]);
  const [importSummary, setImportSummary] = useState('');

  const filteredSkus = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.skus.filter((s) => {
      if (categoryFilter !== 'all' && s.category !== categoryFilter) return false;
      if (ageLabelFilter !== 'all' && s.manufacturerAgeLabel !== ageLabelFilter) return false;
      if (q && !`${s.sku} ${s.name} ${s.brandLabel} ${s.variant} ${s.manufacturerAgeLabel}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [data.skus, search, categoryFilter, ageLabelFilter]);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.assets.filter((a) => {
      if (activeBranchId !== 'all' && a.branchId !== activeBranchId) return false;
      if (statusFilter === 'active_only' && a.archived) return false;
      if (statusFilter !== 'all' && statusFilter !== 'active_only' && a.status !== statusFilter) return false;
      const sku = data.skus.find((s) => s.id === a.skuId);
      if (categoryFilter !== 'all' && sku?.category !== categoryFilter) return false;
      if (ageLabelFilter !== 'all' && sku?.manufacturerAgeLabel !== ageLabelFilter) return false;
      if (q && !`${a.assetCode} ${sku?.sku ?? ''} ${sku?.name ?? ''} ${a.notes}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [data.assets, data.skus, activeBranchId, statusFilter, categoryFilter, ageLabelFilter, search]);

  const openNewSku = () => {
    setEditingSku(null);
    setSkuErrors({});
    setSkuForm({
      sku: '',
      name: '',
      category: 'Building Sets',
      manufacturerAgeLabel: '3+ yrs (Mfr)',
      variant: 'Standard',
      brandLabel: '',
      description: '',
      photoUrl: '',
      retailPrice: 1200,
      rentalRatePerWeek: 180,
      replacementValue: 1100,
      reorderLevel: 3,
    });
    setSkuModalOpen(true);
  };

  const openEditSku = (sku: ToySku) => {
    setEditingSku(sku);
    setSkuErrors({});
    setSkuForm({
      sku: sku.sku,
      name: sku.name,
      category: sku.category,
      manufacturerAgeLabel: sku.manufacturerAgeLabel,
      variant: sku.variant,
      brandLabel: sku.brandLabel,
      description: sku.description,
      photoUrl: sku.photoUrl,
      retailPrice: sku.retailPrice,
      rentalRatePerWeek: sku.rentalRatePerWeek,
      replacementValue: sku.replacementValue,
      reorderLevel: sku.reorderLevel,
    });
    setSkuModalOpen(true);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 800 * 1024) {
      pushToast({ type: 'error', title: 'Image too large', message: 'Please pick a local image under 800 KB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSkuForm((f) => ({ ...f, photoUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const saveSku = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = skuSchema.safeParse({
      ...skuForm,
      retailPrice: Number(skuForm.retailPrice),
      rentalRatePerWeek: Number(skuForm.rentalRatePerWeek),
      replacementValue: Number(skuForm.replacementValue),
      reorderLevel: Number(skuForm.reorderLevel),
    });
    if (!parsed.success) {
      const nextErr: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        nextErr[String(i.path[0])] = i.message;
      });
      setSkuErrors(nextErr);
      return;
    }
    const defaultStock = editingSku
      ? editingSku.retailStockByBranch
      : Object.fromEntries(data.branches.map((b) => [b.id, 0]));
    const res = upsertSku({
      id: editingSku?.id,
      ...parsed.data,
      description: skuForm.description,
      photoUrl: skuForm.photoUrl,
      retailStockByBranch: defaultStock,
      active: editingSku?.active ?? true,
    });
    if (!res.ok) {
      setSkuErrors({ sku: res.error ?? 'Save failed' });
      return;
    }
    pushToast({ type: 'success', title: editingSku ? 'SKU updated' : 'SKU registered', message: parsed.data.sku });
    setSkuModalOpen(false);
  };

  const saveAsset = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createAsset(assetForm);
    if (!res.ok) {
      pushToast({ type: 'error', title: 'Failed to create asset', message: res.error });
      return;
    }
    pushToast({ type: 'success', title: 'Rental asset copy registered' });
    setAssetModalOpen(false);
  };

  const handleExport = (kind: 'csv' | 'xlsx') => {
    const headers = ['SKU', 'Name', 'Category', 'Manufacturer Age Label', 'Variant', 'Retail Price', 'Rental Rate/Wk', 'Retail Stock'];
    const rows = filteredSkus.map((s) => [
      s.sku,
      s.name,
      s.category,
      s.manufacturerAgeLabel,
      s.variant,
      s.retailPrice,
      s.rentalRatePerWeek,
      getBranchRetailStock(s, activeBranchId),
    ]);
    if (kind === 'csv') exportRowsToCsv('leo-toytrack-catalogue.csv', headers, rows);
    else exportRowsToExcel('leo-toytrack-catalogue.xlsx', 'Catalogue', headers, rows);
    pushToast({ type: 'success', title: `Exported ${rows.length} SKU rows (${kind.toUpperCase()})` });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { rows } = await parseSpreadsheetFile(file);
      setImportPreview(rows.slice(0, 10));
      setImportSummary(`Loaded ${rows.length} row(s). Required columns: sku, name, category, manufacturerAgeLabel.`);
    } catch {
      setImportSummary('Unable to parse file. Upload a valid CSV or XLSX.');
    }
  };

  const commitImport = () => {
    let added = 0;
    let skipped = 0;
    for (const row of importPreview) {
      if (!row.sku || !row.name) {
        skipped++;
        continue;
      }
      const res = upsertSku({
        sku: row.sku,
        name: row.name,
        category: (data.settings.categories.includes(row.category as ToyCategory)
          ? row.category
          : 'Building Sets') as ToyCategory,
        manufacturerAgeLabel: row.manufacturerAgeLabel || '3+ yrs (Mfr)',
        variant: row.variant || 'Standard',
        brandLabel: row.brandLabel || 'Imported Label',
        description: row.description || '',
        photoUrl: '',
        retailPrice: Number(row.retailPrice) || 500,
        rentalRatePerWeek: Number(row.rentalRatePerWeek) || 100,
        replacementValue: Number(row.replacementValue) || 500,
        reorderLevel: 3,
        retailStockByBranch: Object.fromEntries(data.branches.map((b) => [b.id, 0])),
        active: true,
      });
      if (res.ok) added++;
      else skipped++;
    }
    pushToast({ type: 'success', title: 'Import complete', message: `Added ${added} SKU(s), skipped ${skipped}.` });
    setImportOpen(false);
    setImportPreview([]);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Toy Catalogue & Inventory"
        subtitle="Playful SKU catalogue filtered by manufacturer-entered age labels (no suitability or safety recommendations)."
        actions={
          <>
            {canExport && (
              <Button variant="secondary" size="sm" onClick={() => handleExport('csv')}>
                <Download className="w-4 h-4" /> CSV
              </Button>
            )}
            {canExport && (
              <Button variant="secondary" size="sm" onClick={() => handleExport('xlsx')}>
                <Download className="w-4 h-4" /> Excel
              </Button>
            )}
            {canCreate && (
              <Button variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
                <Upload className="w-4 h-4" /> Import
              </Button>
            )}
            {canCreate && (
              <Button
                variant="butter"
                size="sm"
                onClick={() => {
                  setAssetForm((f) => ({ ...f, skuId: data.skus[0]?.id ?? '' }));
                  setAssetModalOpen(true);
                }}
              >
                <Plus className="w-4 h-4" /> Add Asset Copy
              </Button>
            )}
            {canCreate && (
              <Button variant="primary" size="sm" onClick={openNewSku}>
                <Plus className="w-4 h-4" /> Register Toy SKU
              </Button>
            )}
          </>
        }
      />

      {/* Tabs + Filters */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-sky-50 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => setTab('skus')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === 'skus' ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              SKU Catalogue ({filteredSkus.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('assets')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === 'assets' ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Rental Asset Copies ({filteredAssets.length})
            </button>
          </div>
          {tab === 'skus' && (
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
              <button
                type="button"
                onClick={() => setViewMode('gallery')}
                aria-label="Gallery view"
                className={`p-1.5 cursor-pointer ${viewMode === 'gallery' ? 'bg-sky-600 text-white' : 'bg-white dark:bg-slate-900 text-slate-500'}`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-label="Table view"
                className={`p-1.5 cursor-pointer ${viewMode === 'table' ? 'bg-sky-600 text-white' : 'bg-white dark:bg-slate-900 text-slate-500'}`}
              >
                <Table2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SKU, name, asset code…"
              className="pl-9"
            />
          </div>
          <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="all">All Categories</option>
            {data.settings.categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
          <Select value={ageLabelFilter} onChange={(e) => setAgeLabelFilter(e.target.value)}>
            <option value="all">All Mfr Age Labels</option>
            {data.settings.ageLabels.map((lbl) => (
              <option key={lbl} value={lbl}>{lbl}</option>
            ))}
          </Select>
          {tab === 'assets' ? (
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="available">Available</option>
              <option value="reserved">Reserved</option>
              <option value="rented_out">Rented Out</option>
              <option value="in_review">In Review</option>
              <option value="held">Held</option>
              <option value="maintenance">Maintenance</option>
              <option value="archived">Archived</option>
            </Select>
          ) : (
            <div className="flex items-center text-[11px] text-slate-500 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/60 rounded-lg px-2.5 py-1.5">
              Manufacturer-entered labels only — not safety ratings.
            </div>
          )}
        </div>
      </Card>

      {/* SKUs View */}
      {tab === 'skus' ? (
        filteredSkus.length === 0 ? (
          <EmptyState
            icon={<Blocks className="w-6 h-6" />}
            title="No matching toy SKUs"
            description="Adjust your search, category, or manufacturer age label filter."
          />
        ) : viewMode === 'gallery' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredSkus.map((sku) => {
              const retailQty = getBranchRetailStock(sku, activeBranchId);
              const skuAssets = data.assets.filter(
                (a) => !a.archived && a.skuId === sku.id && (activeBranchId === 'all' || a.branchId === activeBranchId)
              );
              const availCount = skuAssets.filter((a) => a.status === 'available').length;
              return (
                <Card
                  key={sku.id}
                  className="overflow-hidden flex flex-col hover:shadow-md transition-shadow border-slate-200 dark:border-slate-800"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedSku(sku)}
                    className="relative bg-sky-50 dark:bg-slate-800 aspect-[3/2] overflow-hidden cursor-pointer text-left"
                  >
                    <img
                      src={sku.photoUrl}
                      alt={sku.name}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-2.5 left-2.5 rounded-full bg-white/95 dark:bg-slate-900/90 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300 shadow-xs">
                      {sku.manufacturerAgeLabel}
                    </span>
                    {retailQty <= sku.reorderLevel && (
                      <span className="absolute top-2.5 right-2.5 rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">
                        Low Retail
                      </span>
                    )}
                  </button>
                  <div className="p-3.5 flex-1 flex flex-col gap-2">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
                        <span>{sku.sku}</span>
                        <span>{sku.category}</span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5 line-clamp-2">
                        {sku.name}
                      </h3>
                      <p className="text-[11px] text-slate-500">{sku.variant} • {sku.brandLabel}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs mt-auto pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div>
                        <span className="text-[10px] text-slate-400 block">Retail / Rental</span>
                        <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatCurrencyCompact(sku.retailPrice)}
                        </span>
                        <span className="text-slate-400"> / {formatCurrencyCompact(sku.rentalRatePerWeek)}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-slate-400 block">Stock (Ret / Rnt)</span>
                        <span className="font-bold text-sky-700 dark:text-sky-300 tabular-nums">
                          {retailQty}
                        </span>
                        <span className="text-slate-400"> / {availCount}:{skuAssets.length}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 pt-1">
                      <Button variant="secondary" size="sm" className="flex-1" onClick={() => setSelectedSku(sku)}>
                        Details
                      </Button>
                      {canEdit && (
                        <Button variant="ghost" size="sm" onClick={() => openEditSku(sku)} aria-label={`Edit ${sku.sku}`}>
                          <Edit3 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card className="overflow-hidden">
            <div className="table-wrapper" tabIndex={0} role="region" aria-label="Toy SKU catalogue table">
              <table className="leo-table text-xs">
                <thead>
                  <tr className="bg-sky-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-left">
                    <th className="px-4 py-3 font-semibold">SKU / Name</th>
                    <th className="px-3 py-3 font-semibold">Category</th>
                    <th className="px-3 py-3 font-semibold">Mfr Age Label</th>
                    <th className="px-3 py-3 font-semibold">Variant</th>
                    <th className="px-3 py-3 font-semibold text-right">Retail Price</th>
                    <th className="px-3 py-3 font-semibold text-right">Rental/Wk</th>
                    <th className="px-3 py-3 font-semibold text-right">Retail Stock</th>
                    <th className="px-3 py-3 font-semibold text-right">Rental Copies</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredSkus.map((sku) => {
                    const retailQty = getBranchRetailStock(sku, activeBranchId);
                    const copies = data.assets.filter(
                      (a) => !a.archived && a.skuId === sku.id && (activeBranchId === 'all' || a.branchId === activeBranchId)
                    ).length;
                    return (
                      <tr key={sku.id} className="hover:bg-sky-50/40 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <img src={sku.photoUrl} alt="" className="w-10 h-7 rounded object-cover border border-slate-200 dark:border-slate-700" />
                            <div>
                              <div className="font-bold text-slate-900 dark:text-slate-100">{sku.sku}</div>
                              <div className="text-[11px] text-slate-500">{sku.name}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3">{sku.category}</td>
                        <td className="px-3 py-3"><Badge tone="butter">{sku.manufacturerAgeLabel}</Badge></td>
                        <td className="px-3 py-3">{sku.variant}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{formatCurrencyCompact(sku.retailPrice)}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{formatCurrencyCompact(sku.rentalRatePerWeek)}</td>
                        <td className="px-3 py-3 text-right tabular-nums font-semibold">{retailQty}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{copies}</td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <Button variant="ghost" size="sm" onClick={() => setSelectedSku(sku)}>View</Button>
                          {canEdit && <Button variant="ghost" size="sm" onClick={() => openEditSku(sku)}>Edit</Button>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : (
        <Card className="overflow-hidden">
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Rental asset copies table">
            <table className="leo-table text-xs">
              <thead>
                <tr className="bg-sky-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-left">
                  <th className="px-4 py-3 font-semibold">Asset ID</th>
                  <th className="px-3 py-3 font-semibold">Linked SKU</th>
                  <th className="px-3 py-3 font-semibold">Branch</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-3 py-3 font-semibold">Condition</th>
                  <th className="px-3 py-3 font-semibold">Last Movement</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredAssets.map((a) => {
                  const sku = data.skus.find((s) => s.id === a.skuId);
                  const branch = data.branches.find((b) => b.id === a.branchId);
                  return (
                    <tr key={a.id} className="hover:bg-sky-50/40 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-bold text-sky-700 dark:text-sky-300">{a.assetCode}</td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{sku?.sku}</div>
                        <div className="text-[11px] text-slate-500">{sku?.name}</div>
                      </td>
                      <td className="px-3 py-3">{branch?.name ?? a.branchId}</td>
                      <td className="px-3 py-3"><StatusBadge status={a.status} /></td>
                      <td className="px-3 py-3">
                        {a.conditionSummary}
                        {a.missingPartsFlag && <span className="ml-1.5 text-[10px] font-bold text-rose-600">(Missing parts)</span>}
                      </td>
                      <td className="px-3 py-3 tabular-nums text-slate-500">{formatDateTime(a.lastMovementAt)}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <Button variant="ghost" size="sm" onClick={() => setSelectedAsset(a)}>Details</Button>
                        {canArchive && (
                          <Button variant="ghost" size="sm" onClick={() => toggleArchiveAsset(a.id)} aria-label="Archive or restore asset">
                            {a.archived ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* SKU Create/Edit Modal */}
      <Modal
        open={skuModalOpen}
        onClose={() => setSkuModalOpen(false)}
        title={editingSku ? `Edit SKU ${editingSku.sku}` : 'Register New Toy SKU'}
        subtitle="Enter manufacturer-supplied labels only. Rental assets and retail stock remain separate pools."
      >
        <form onSubmit={saveSku} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="SKU Code" required error={skuErrors.sku}>
              <Input value={skuForm.sku} onChange={(e) => setSkuForm({ ...skuForm, sku: e.target.value })} placeholder="e.g. TT-BLD-301" />
            </Field>
            <Field label="Brand Label" required error={skuErrors.brandLabel}>
              <Input value={skuForm.brandLabel} onChange={(e) => setSkuForm({ ...skuForm, brandLabel: e.target.value })} placeholder="e.g. Kaveri Bricks" />
            </Field>
            <Field label="Toy Name" required error={skuErrors.name}>
              <Input value={skuForm.name} onChange={(e) => setSkuForm({ ...skuForm, name: e.target.value })} />
            </Field>
            <Field label="Category" required>
              <Select value={skuForm.category} onChange={(e) => setSkuForm({ ...skuForm, category: e.target.value as ToyCategory })}>
                {data.settings.categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Field>
            <Field label="Manufacturer Age Label" required error={skuErrors.manufacturerAgeLabel} hint="Manufacturer-entered only">
              <Select value={skuForm.manufacturerAgeLabel} onChange={(e) => setSkuForm({ ...skuForm, manufacturerAgeLabel: e.target.value })}>
                {data.settings.ageLabels.map((lbl) => <option key={lbl} value={lbl}>{lbl}</option>)}
              </Select>
            </Field>
            <Field label="Variant" required error={skuErrors.variant}>
              <Input value={skuForm.variant} onChange={(e) => setSkuForm({ ...skuForm, variant: e.target.value })} />
            </Field>
            <Field label="Retail Price (₹)" required error={skuErrors.retailPrice}>
              <Input type="number" min={0} value={skuForm.retailPrice} onChange={(e) => setSkuForm({ ...skuForm, retailPrice: Number(e.target.value) })} />
            </Field>
            <Field label="Rental Rate / Week (₹)" required error={skuErrors.rentalRatePerWeek}>
              <Input type="number" min={0} value={skuForm.rentalRatePerWeek} onChange={(e) => setSkuForm({ ...skuForm, rentalRatePerWeek: Number(e.target.value) })} />
            </Field>
            <Field label="Replacement Value (₹)" required>
              <Input type="number" min={0} value={skuForm.replacementValue} onChange={(e) => setSkuForm({ ...skuForm, replacementValue: Number(e.target.value) })} />
            </Field>
            <Field label="Retail Reorder Level">
              <Input type="number" min={0} value={skuForm.reorderLevel} onChange={(e) => setSkuForm({ ...skuForm, reorderLevel: Number(e.target.value) })} />
            </Field>
          </div>
          <Field label="Description">
            <Textarea rows={2} value={skuForm.description} onChange={(e) => setSkuForm({ ...skuForm, description: e.target.value })} />
          </Field>
          <Field label="Local Photo Preview (optional)" hint="Stored locally as DataURL; leaves artwork auto-generated if empty.">
            <input type="file" accept="image/*" onChange={handlePhotoUpload} className="text-xs" />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setSkuModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">{editingSku ? 'Save Changes' : 'Register SKU'}</Button>
          </div>
        </form>
      </Modal>

      {/* Asset Create Modal */}
      <Modal
        open={assetModalOpen}
        onClose={() => setAssetModalOpen(false)}
        title="Register Individual Rental Asset Copy"
        subtitle="Each copy receives a unique circulation ID for rental tracking and return review."
        maxWidth="max-w-md"
      >
        <form onSubmit={saveAsset} className="space-y-3">
          <Field label="Linked SKU" required>
            <Select value={assetForm.skuId} onChange={(e) => setAssetForm({ ...assetForm, skuId: e.target.value })}>
              {data.skus.map((s) => <option key={s.id} value={s.id}>{s.sku} — {s.name}</option>)}
            </Select>
          </Field>
          <Field label="Branch" required>
            <Select value={assetForm.branchId} onChange={(e) => setAssetForm({ ...assetForm, branchId: e.target.value })}>
              {data.branches.filter((b) => b.active).map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
            </Select>
          </Field>
          <Field label="Initial Condition" required>
            <Select
              value={assetForm.conditionSummary}
              onChange={(e) => setAssetForm({ ...assetForm, conditionSummary: e.target.value as ToyAsset['conditionSummary'] })}
            >
              <option value="Like New">Like New</option>
              <option value="Good">Good</option>
              <option value="Fair">Fair</option>
            </Select>
          </Field>
          <Field label="Notes">
            <Textarea rows={2} value={assetForm.notes} onChange={(e) => setAssetForm({ ...assetForm, notes: e.target.value })} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setAssetModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="butter">Create Asset Copy</Button>
          </div>
        </form>
      </Modal>

      {/* CSV Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Toy SKUs (CSV / Excel)"
        subtitle="Preview rows before importing into local browser storage."
      >
        <div className="space-y-3">
          <input type="file" accept=".csv,.xlsx,.xls" onChange={handleImportFile} className="text-xs" />
          {importSummary && <p className="text-xs text-slate-600 dark:text-slate-300">{importSummary}</p>}
          {importPreview.length > 0 && (
            <div className="table-wrapper border rounded-lg border-slate-200 dark:border-slate-700">
              <table className="leo-table text-[11px]">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800 text-left">
                    {Object.keys(importPreview[0]).slice(0, 5).map((h) => (
                      <th key={h} className="px-2 py-1.5 font-semibold">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {importPreview.map((row, idx) => (
                    <tr key={idx}>
                      {Object.keys(importPreview[0]).slice(0, 5).map((h) => (
                        <td key={h} className="px-2 py-1.5">{row[h]}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setImportOpen(false)}>Cancel</Button>
            <Button variant="primary" disabled={importPreview.length === 0} onClick={commitImport}>
              Import Previewed Rows
            </Button>
          </div>
        </div>
      </Modal>

      {/* SKU Detail SlideOver */}
      <SlideOver
        open={!!selectedSku}
        onClose={() => setSelectedSku(null)}
        title={selectedSku?.name ?? ''}
        subtitle={selectedSku ? `${selectedSku.sku} • ${selectedSku.manufacturerAgeLabel}` : ''}
      >
        {selectedSku && (
          <div className="space-y-4">
            <img src={selectedSku.photoUrl} alt={selectedSku.name} className="w-full h-44 object-cover rounded-xl border border-slate-200 dark:border-slate-700" />
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-sky-50 dark:bg-slate-800 p-3">
                <span className="text-slate-500 block">Retail Price</span>
                <span className="text-base font-bold">{formatCurrencyCompact(selectedSku.retailPrice)}</span>
              </div>
              <div className="rounded-xl bg-amber-50 dark:bg-slate-800 p-3">
                <span className="text-slate-500 block">Weekly Rental Rate</span>
                <span className="text-base font-bold">{formatCurrencyCompact(selectedSku.rentalRatePerWeek)}</span>
              </div>
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase text-slate-500 mb-2">Retail Stock by Branch</h3>
              <div className="grid grid-cols-3 gap-2">
                {data.branches.map((b) => (
                  <div key={b.id} className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-center">
                    <div className="text-[11px] text-slate-500">{b.code}</div>
                    <div className="text-sm font-bold tabular-nums">{selectedSku.retailStockByBranch[b.id] ?? 0}</div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase text-slate-500 mb-2">Linked Rental Asset Copies</h3>
              <div className="space-y-2">
                {data.assets.filter((a) => a.skuId === selectedSku.id).map((a) => (
                  <div key={a.id} className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs">
                    <div>
                      <span className="font-bold">{a.assetCode}</span>
                      <span className="ml-2 text-slate-500">{data.branches.find((b) => b.id === a.branchId)?.code}</span>
                    </div>
                    <StatusBadge status={a.status} />
                  </div>
                ))}
              </div>
            </div>
            {canCreate && (
              <div className="flex gap-2">
                <Button
                  variant="butter"
                  size="sm"
                  onClick={() => {
                    createAsset({
                      skuId: selectedSku.id,
                      branchId: activeBranchId === 'all' ? data.branches[0].id : activeBranchId,
                      conditionSummary: 'Like New',
                      notes: 'Quick-added from SKU panel',
                    });
                    pushToast({ type: 'success', title: 'Added new rental copy' });
                  }}
                >
                  <Copy className="w-3.5 h-3.5" /> Add Rental Copy
                </Button>
                {canEdit && (
                  <Button variant="secondary" size="sm" onClick={() => { setSelectedSku(null); openEditSku(selectedSku); }}>
                    <Edit3 className="w-3.5 h-3.5" /> Edit SKU
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </SlideOver>

      {/* Asset Detail SlideOver */}
      <SlideOver
        open={!!selectedAsset}
        onClose={() => setSelectedAsset(null)}
        title={selectedAsset?.assetCode ?? ''}
        subtitle={selectedAsset ? `Circulation & condition history` : ''}
      >
        {selectedAsset && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <StatusBadge status={selectedAsset.status} />
              {canEdit && !selectedAsset.archived && (
                <Select
                  className="w-44"
                  value={selectedAsset.status}
                  onChange={(e) => {
                    updateAsset(selectedAsset.id, { status: e.target.value as ToyAsset['status'] });
                    setSelectedAsset({ ...selectedAsset, status: e.target.value as ToyAsset['status'] });
                  }}
                >
                  <option value="available">Available</option>
                  <option value="held">Held</option>
                  <option value="maintenance">Maintenance</option>
                </Select>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">{selectedAsset.notes || 'No notes.'}</p>
            <div>
              <h3 className="text-xs font-bold uppercase text-slate-500 mb-3">Movement Timeline</h3>
              <RecordTimeline events={selectedAsset.timeline} />
            </div>
          </div>
        )}
      </SlideOver>
    </div>
  );
}
