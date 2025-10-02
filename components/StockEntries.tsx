

import React, { useState, useMemo } from 'react';
import type { MockData, PurchaseRecord, Species, Lot, Provenance, Srs, Prestataire, SeedStand, StockItem, Reception, Role, NotificationType } from '../types';
import Card from './shared/Card';
import Table from './shared/Table';
import type { Column } from './shared/Table';
import Modal from './shared/Modal';
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from 'recharts';
// FIX: Import addItem to persist new stock entries.
import { addItem } from '../services/apiService';

interface StockEntriesProps {
    data: MockData;
    // FIX: Changed setData to reloadData to refetch data from the server after mutations.
    reloadData: () => Promise<void>;
    currentUserRole: Role;
    // FIX: Added showNotification for user feedback.
    showNotification: (notification: NotificationType) => void;
}

interface StockEntryRow {
    id: string; // stock item id
    lotId: string;
    speciesId: string;
    speciesName: string;
    quantityKg: number;
    entryDate: string;
    srsName: string;
    origin: 'Récolte' | 'Achat';
    sourceName: string; // Prestataire name or Seed Stand name
    purchaseRecordId?: string;
}

interface MemoizedData {
    speciesMap: Map<string, Species>;
    prestataireMap: Map<string, Prestataire>;
    lotMap: Map<string, Lot>;
    srsMap: Map<string, string>;
    seedStandMap: Map<string, string>;
    purchaseRecordMapByLotId: Map<string, string>;
    provenanceMap: Map<string, Provenance>;
    purchaseRecordMapById: Map<string, PurchaseRecord>;
    receptionMapByPurchaseId: Map<string, Reception[]>;
}

const srsIdMap: { [key: string]: string } = {
    'SRS Azrou': 'srs-01',
    'SRS Sidi Amira': 'srs-02',
    'SRS Chefchaouen': 'srs-03',
    'SRS Marrakech': 'srs-04',
};


const DetailsModal: React.FC<{
    isOpen: boolean;
    onClose: () => void;
    entry: StockEntryRow | null;
    dataMaps: MemoizedData;
}> = ({ isOpen, onClose, entry, dataMaps }) => {
    if (!isOpen || !entry) return null;

    const { lotMap, purchaseRecordMapById, provenanceMap, receptionMapByPurchaseId } = dataMaps;
    const lot = lotMap.get(entry.lotId);
    const purchaseRecord = entry.purchaseRecordId ? purchaseRecordMapById.get(entry.purchaseRecordId) : null;
    const provenance = lot?.provenanceId ? provenanceMap.get(lot.provenanceId) : null;

    let receptionReportNumber: string | undefined = undefined;
    if (purchaseRecord) {
        const receptionsForPurchase = receptionMapByPurchaseId.get(purchaseRecord.id);
        if (receptionsForPurchase) {
            const matchingReception = receptionsForPurchase.find(r => 
                r.receptionDate === entry.entryDate && r.quantityReceivedKg === entry.quantityKg
            );
            if (matchingReception) {
                receptionReportNumber = matchingReception.receptionReportNumber;
            }
        }
    }


    const DetailItem: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
        <div>
            <dt className="text-sm font-medium text-slate-700">{label}</dt>
            <dd className="mt-1 text-sm text-slate-900 font-semibold">{value || 'N/A'}</dd>
        </div>
    );

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`Détails de l'Entrée: Lot ${entry.lotId}`}>
            <div className="space-y-6">
                <Card className="bg-slate-50">
                     <h3 className="text-lg font-semibold text-slate-800 mb-3 border-b pb-2">Informations Générales</h3>
                     <dl className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <DetailItem label="Espèce" value={entry.speciesName} />
                        <DetailItem label="Quantité entrée" value={`${entry.quantityKg.toFixed(2)} kg`} />
                        <DetailItem label="Date d'entrée" value={new Date(entry.entryDate).toLocaleDateString()} />
                        <DetailItem label="SRS de stockage" value={entry.srsName} />
                     </dl>
                </Card>

                 <Card className="bg-slate-50">
                     <h3 className="text-lg font-semibold text-slate-800 mb-3 border-b pb-2">Détails du Lot</h3>
                     <dl className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <DetailItem label="ID du Lot" value={lot?.id} />
                        <DetailItem label="Origine" value={lot?.prestataireId ? 'Achat' : 'Récolte'} />
                        <DetailItem label="Année de récolte/achat" value={lot?.harvestYear} />
                        {provenance && <DetailItem label="Provenance" value={`${provenance.name} (${provenance.code})`} />}
                     </dl>
                </Card>
                
                <Card className="bg-slate-50">
                    <h3 className="text-lg font-semibold text-slate-800 mb-3 border-b pb-2">Informations sur la Source</h3>
                    <dl className="grid grid-cols-1 md:grid-cols-2 gap-4">
                         <DetailItem label="Origine" value={entry.origin} />
                         <DetailItem label="Source" value={entry.sourceName} />
                    </dl>
                    {purchaseRecord && (
                        <>
                            <h4 className="text-md font-semibold text-slate-700 mt-4 pt-4 border-t">Détails de l'Achat</h4>
                            <dl className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-2">
                                <DetailItem label="Type d'achat" value={purchaseRecord.purchaseType} />
                                <DetailItem label="N° BC / Marché" value={purchaseRecord.purchaseOrderNumber} />
                                <DetailItem label="N° PV Réception" value={receptionReportNumber} />
                            </dl>
                        </>
                    )}
                </Card>
                 <div className="flex justify-end pt-2">
                    <button onClick={onClose} className="px-4 py-2 bg-slate-200 text-slate-800 rounded-md hover:bg-slate-300">Fermer</button>
                </div>
            </div>
        </Modal>
    );
};


const StockEntries: React.FC<StockEntriesProps> = ({ data, reloadData, currentUserRole, showNotification }) => {
    const { purchaseRecords, species, prestataires, lots, stockItems: allStockItems, srs, provenances, seedStands } = data;
    const [searchTerm, setSearchTerm] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [filterOrigin, setFilterOrigin] = useState('');
    
    const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
    const [selectedEntry, setSelectedEntry] = useState<StockEntryRow | null>(null);

    const [isEntryModalOpen, setIsEntryModalOpen] = useState(false);
    const [selectedLotForEntry, setSelectedLotForEntry] = useState<string>('');
    const [extractedQuantity, setExtractedQuantity] = useState<number | undefined>();

    const visibleStockItems = useMemo(() => {
        if (!currentUserRole || currentUserRole === 'Central SSP') {
            return allStockItems;
        }
        const srsId = srsIdMap[currentUserRole];
        return allStockItems.filter(item => item.srsId === srsId);
    }, [allStockItems, currentUserRole]);

    const dataMaps = useMemo(() => {
        const speciesMap = new Map(species.map(s => [s.id, s]));
        const prestataireMap = new Map(prestataires.map(p => [p.id, p]));
        const lotMap = new Map(lots.map(l => [l.id, l]));
        const srsMap = new Map(srs.map(s => [s.id, s.name]));
        const seedStandMap = new Map(seedStands.map(ss => [ss.id, ss.name]));
        const purchaseRecordMapByLotId = new Map(purchaseRecords.map(p => [p.lotId, p.id]));
        const purchaseRecordMapById = new Map(purchaseRecords.map(p => [p.id, p]));
        const provenanceMap = new Map(provenances.map(p => [p.id, p]));
        const receptionMapByPurchaseId = data.receptions.reduce((acc, r) => {
            if (!acc.has(r.purchaseRecordId)) {
                acc.set(r.purchaseRecordId, []);
            }
            acc.get(r.purchaseRecordId)!.push(r);
            return acc;
        }, new Map<string, Reception[]>());

        return { speciesMap, prestataireMap, lotMap, srsMap, seedStandMap, purchaseRecordMapByLotId, purchaseRecordMapById, provenanceMap, receptionMapByPurchaseId };
    }, [species, prestataires, lots, srs, seedStands, purchaseRecords, provenances, data.receptions]);


    const { speciesMap, lotMap, srsMap, prestataireMap, seedStandMap, purchaseRecordMapByLotId } = dataMaps;

    const filteredEntries = useMemo(() => {
        const allEntries: StockEntryRow[] = visibleStockItems.map(item => {
            const lot = lotMap.get(item.lotId);
            const speciesName = speciesMap.get(item.speciesId)?.commonName || 'Inconnu';
            const srsName = srsMap.get(item.srsId) || 'Inconnu';
            
            let origin: 'Récolte' | 'Achat' = lot?.prestataireId ? 'Achat' : 'Récolte';
            let sourceName = 'N/A';
            
            if (lot) {
                if (lot.prestataireId) {
                    sourceName = prestataireMap.get(lot.prestataireId)?.name || 'Inconnu';
                } else if (lot.seedStandId) {
                    sourceName = seedStandMap.get(lot.seedStandId) || 'Inconnu';
                }
            }
            
            return {
                id: item.id,
                lotId: item.lotId,
                speciesId: item.speciesId,
                speciesName,
                quantityKg: Number(item.quantityKg || 0),
                entryDate: item.entryDate,
                srsName,
                origin,
                sourceName,
                purchaseRecordId: purchaseRecordMapByLotId.get(item.lotId),
            };
        });

        return allEntries.filter(entry => {
            const searchTermLower = searchTerm.toLowerCase();
            const matchesSearch = (
                entry.lotId.toLowerCase().includes(searchTermLower) ||
                entry.speciesName.toLowerCase().includes(searchTermLower) ||
                entry.sourceName.toLowerCase().includes(searchTermLower) ||
                entry.origin.toLowerCase().includes(searchTermLower)
            );

            const entryDate = new Date(entry.entryDate);
            const start = startDate ? new Date(startDate) : null;
            const end = endDate ? new Date(endDate) : null;
            if (start) start.setHours(0, 0, 0, 0);
            if (end) end.setHours(23, 59, 59, 999);
            const matchesDate = (!start || entryDate >= start) && (!end || entryDate <= end);

            const matchesOrigin = !filterOrigin || entry.origin === filterOrigin;

            return matchesSearch && matchesDate && matchesOrigin;
        });
    }, [visibleStockItems, searchTerm, startDate, endDate, filterOrigin, dataMaps]);
    
    const { totalQuantity, speciesCount, entryCount, originChartData } = useMemo(() => {
        const totalQuantity = filteredEntries.reduce((sum, entry) => sum + entry.quantityKg, 0);
        const speciesCount = new Set(filteredEntries.map(e => e.speciesName)).size;
        const entryCount = filteredEntries.length;
        
        const quantityByOrigin = filteredEntries.reduce((acc, entry) => {
            acc[entry.origin] = (acc[entry.origin] || 0) + entry.quantityKg;
            return acc;
        }, {} as Record<'Récolte' | 'Achat', number>);

        const originChartData = [
            { name: 'Récolte', value: quantityByOrigin['Récolte'] || 0 },
            { name: 'Achat', value: quantityByOrigin['Achat'] || 0 },
        ].filter(d => d.value > 0);

        return { totalQuantity, speciesCount, entryCount, originChartData };
    }, [filteredEntries]);

    const handleOpenDetails = (entry: StockEntryRow) => {
        setSelectedEntry(entry);
        setIsDetailsModalOpen(true);
    };
    
    const handleCloseDetails = () => {
        setIsDetailsModalOpen(false);
        setSelectedEntry(null);
    };

    const handleOpenEntryModal = () => {
        setSelectedLotForEntry('');
        setExtractedQuantity(undefined);
        setIsEntryModalOpen(true);
    }
    
    const handleCloseEntryModal = () => {
        setIsEntryModalOpen(false);
    }

    const handleSaveNewEntry = async () => {
        if (!selectedLotForEntry) {
            showNotification({ type: 'error', message: "Veuillez sélectionner un lot." });
            return;
        }
        const lot = lotMap.get(selectedLotForEntry);
        if (!lot) {
             showNotification({ type: 'error', message: "Lot non trouvé." });
            return;
        }

        const quantity = lot.prestataireId ? lot.quantityKg : extractedQuantity;

        if (!quantity || quantity <= 0) {
            showNotification({ type: 'error', message: "Veuillez saisir une quantité valide." });
            return;
        }
        
        const newStockItem: Omit<StockItem, 'id'> = {
            lotId: lot.id,
            speciesId: lot.speciesId,
            quantityKg: quantity,
            entryDate: new Date().toISOString().split('T')[0],
            srsId: lot.srsId,
        };
        
        try {
            await addItem('stockItems', newStockItem);
            showNotification({ type: 'success', message: "Nouvelle entrée en stock créée avec succès." });
            await reloadData();
            handleCloseEntryModal();
        } catch (error) {
            console.error("Failed to save new stock entry", error);
            showNotification({ type: 'error', message: "Erreur lors de la création de l'entrée en stock." });
        }
    }
    
    const lotsAvailableForStockEntry = useMemo(() => {
        const stockedLotIds = new Set(allStockItems.map(si => si.lotId));
        return lots.filter(lot => !stockedLotIds.has(lot.id));
    }, [lots, allStockItems]);


    const columns: Column<StockEntryRow>[] = [
        { Header: 'ID Lot', accessor: 'lotId' },
        { Header: 'Espèce', accessor: 'speciesName' },
        { Header: 'Origine', accessor: 'origin', Cell: ({ value }) => {
            const isPurchase = value === 'Achat';
            const color = isPurchase ? 'bg-emerald-100 text-emerald-800' : 'bg-sky-100 text-sky-800';
            const Icon = isPurchase ? PurchaseIcon : HarvestIcon;
            return <span className={`inline-flex items-center px-2.5 py-1 text-xs font-medium rounded-full ${color}`}><Icon className="mr-1.5 h-4 w-4" />{value}</span>;
        }},
        { Header: 'Source', accessor: 'sourceName' },
        { Header: 'Date Entrée', accessor: 'entryDate' },
        { Header: 'Qté (Kg)', accessor: (row) => row.quantityKg.toFixed(2) },
        {
            Header: 'Actions',
            accessor: 'id',
            Cell: ({ row }) => (
                <div className="flex space-x-1">
                    <button onClick={() => handleOpenDetails(row)} className="text-slate-500 hover:text-slate-800" title="Détails"><InfoIcon /></button>
                </div>
            )
        }
    ];

    const PIE_COLORS = ['#38bdf8', '#34d399']; // sky-400, emerald-400

    return (
        <div className="space-y-6">
            <h1 className="text-3xl font-bold text-slate-800">Entrées en Stock</h1>
            
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                 <div className="lg:col-span-1 space-y-6">
                    <Card>
                        <h2 className="text-xl font-semibold text-slate-700 mb-4">Résumé des Entrées</h2>
                        <div className="grid grid-cols-3 gap-4 text-center">
                            <div>
                                <WeightIcon className="mx-auto h-7 w-7 text-emerald-500 mb-1" />
                                <p className="text-2xl font-bold text-slate-800">{totalQuantity.toFixed(2)}</p>
                                <p className="text-xs text-slate-500">Kg Entrés</p>
                            </div>
                             <div>
                                <SpeciesIcon className="mx-auto h-7 w-7 text-purple-500 mb-1" />
                                <p className="text-2xl font-bold text-slate-800">{speciesCount}</p>
                                <p className="text-xs text-slate-500">Espèces</p>
                            </div>
                             <div>
                                <EntryIcon className="mx-auto h-7 w-7 text-blue-500 mb-1" />
                                <p className="text-2xl font-bold text-slate-800">{entryCount}</p>
                                <p className="text-xs text-slate-500">Entrées</p>
                            </div>
                        </div>
                    </Card>
                     <Card>
                        <h2 className="text-xl font-semibold text-slate-700 mb-2">Origine des Entrées (par Kg)</h2>
                         <div className="w-full h-56">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={originChartData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                                         {originChartData.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                                        ))}
                                    </Pie>
                                    <Tooltip formatter={(value: number) => `${value.toFixed(2)} kg`} />
                                    <Legend />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                    </Card>
                </div>

                <div className="lg:col-span-2">
                    <Card>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4 items-end">
                            <div className="lg:col-span-2">
                                <label htmlFor="search" className="block text-sm font-medium text-slate-700">Rechercher</label>
                                <input id="search" type="text" placeholder="Lot, espèce, fournisseur..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)}
                                    className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-rose-500" />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label htmlFor="startDate" className="block text-sm font-medium text-slate-700">De</label>
                                    <input id="startDate" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-rose-500"/>
                                </div>
                                <div>
                                    <label htmlFor="endDate" className="block text-sm font-medium text-slate-700">À</label>
                                    <input id="endDate" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-rose-500"/>
                                </div>
                            </div>
                            <div>
                                <label htmlFor="originFilter" className="block text-sm font-medium text-slate-700">Origine</label>
                                <select 
                                    id="originFilter"
                                    value={filterOrigin}
                                    onChange={e => setFilterOrigin(e.target.value)}
                                    className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-rose-500"
                                >
                                    <option value="">Toutes</option>
                                    <option value="Récolte">Récolte</option>
                                    <option value="Achat">Achat</option>
                                </select>
                            </div>
                        </div>
                         <div className="flex justify-end mb-4">
                             <button onClick={handleOpenEntryModal} className="px-4 py-2 bg-rose-600 text-white font-semibold rounded-md hover:bg-rose-700 transition-colors shadow">
                                Nouvelle Entrée en Stock
                             </button>
                        </div>
                        <Table columns={columns} data={filteredEntries} />
                    </Card>
                </div>
            </div>

            <DetailsModal isOpen={isDetailsModalOpen} onClose={handleCloseDetails} entry={selectedEntry} dataMaps={dataMaps} />

            {isEntryModalOpen && (
                 <Modal isOpen={isEntryModalOpen} onClose={handleCloseEntryModal} title="Nouvelle Entrée en Stock à partir d'un Lot">
                    <div className="space-y-4">
                         <div>
                            <label className="block text-sm font-medium text-slate-700">Sélectionner un Lot</label>
                            <select value={selectedLotForEntry} onChange={e => setSelectedLotForEntry(e.target.value)} className="mt-1 block w-full input-field">
                                <option value="">Choisir un lot non stocké...</option>
                                {lotsAvailableForStockEntry.map(lot => (
                                    <option key={lot.id} value={lot.id}>
                                        {lot.id} ({speciesMap.get(lot.speciesId)?.commonName})
                                    </option>
                                ))}
                            </select>
                        </div>

                        {selectedLotForEntry && lotMap.get(selectedLotForEntry) && (() => {
                            const lot = lotMap.get(selectedLotForEntry)!;
                            const isPurchase = !!lot.prestataireId;
                            return (
                                <Card className="bg-slate-50">
                                    <dl className="grid grid-cols-2 gap-4 text-sm">
                                        <DetailItem label="Origine" value={isPurchase ? 'Achat' : 'Récolte'} />
                                        <DetailItem label="Espèce" value={speciesMap.get(lot.speciesId)?.commonName} />
                                        <DetailItem label={isPurchase ? "Qté Achetée (kg)" : "Poids Brut (kg)"} value={lot.quantityKg.toFixed(2)} />
                                        <DetailItem label="Date" value={lot.harvestDate} />
                                    </dl>
                                    <div className="mt-4 pt-4 border-t">
                                        <label className="block text-sm font-medium text-slate-700">
                                            {isPurchase ? "Quantité de Semences à stocker (kg)" : "Quantité de Semences Extraite (kg)"}
                                        </label>
                                         <input 
                                            type="number" 
                                            value={isPurchase ? lot.quantityKg : extractedQuantity || ''}
                                            onChange={e => setExtractedQuantity(e.target.valueAsNumber)}
                                            readOnly={isPurchase}
                                            className={`mt-1 block w-full input-field ${isPurchase ? 'bg-slate-200 cursor-not-allowed' : ''}`}
                                        />
                                    </div>
                                </Card>
                            )
                        })()}
                        
                         <div className="flex justify-end space-x-3 pt-4">
                            <button onClick={handleCloseEntryModal} className="px-4 py-2 bg-slate-200 text-slate-800 rounded-md hover:bg-slate-300">Annuler</button>
                            <button onClick={handleSaveNewEntry} className="px-4 py-2 bg-rose-600 text-white rounded-md hover:bg-rose-700">Créer l'Entrée</button>
                        </div>
                    </div>
                 </Modal>
            )}

        </div>
    );
};
// Helper for Modal
const DetailItem: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
    <div>
        <dt className="text-sm font-medium text-slate-700">{label}</dt>
        <dd className="mt-1 text-sm text-slate-900 font-semibold">{value || 'N/A'}</dd>
    </div>
);


// --- ICONS ---
const WeightIcon: React.FC<{className?: string}> = ({className}) => (<svg xmlns="http://www.w3.org/2000/svg" className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4" /></svg>);
const SpeciesIcon: React.FC<{className?: string}> = ({className}) => (<svg xmlns="http://www.w3.org/2000/svg" className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /><path strokeLinecap="round" strokeLinejoin="round" d="M14.828 7.172a4 4 0 00-5.656 0M9.172 16.828a4 4 0 005.656 0M9 12a2 2 0 104 0 2 2 0 00-4 0z" /></svg>);
const EntryIcon: React.FC<{className?: string}> = ({className}) => (<svg xmlns="http://www.w3.org/2000/svg" className={className} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" /></svg>);
const InfoIcon = () => (<svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" /></svg>);
const HarvestIcon: React.FC<{className?: string}> = ({className}) => (<svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 20 20" fill="currentColor"><path d="M10.75 10.042A4.501 4.501 0 006.5 6.12V3.5a.5.5 0 00-1 0v2.62a4.501 4.501 0 00-4.25 3.922C1.002 10.73 1 11.362 1 12c0 3.866 3.582 7 8 7s8-3.134 8-7c0-.639-.002-1.27-.25-1.958zM14.5 9a3.5 3.5 0 11-7 0 3.5 3.5 0 017 0z" /></svg>);
const PurchaseIcon: React.FC<{className?: string}> = ({className}) => (<svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 20 20" fill="currentColor"><path d="M3 1a1 1 0 000 2h1.22l.305 1.222a.997.997 0 00.01.042l1.358 5.43-.893.892C3.74 11.846 4.632 14 6.414 14H15a1 1 0 000-2H6.414l1-1H14a1 1 0 00.894-.553l3-6A1 1 0 0017 3H6.28l-.31-1.243A1 1 0 005 1H3zM16 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zM6.5 18a1.5 1.5 0 100-3 1.5 1.5 0 000 3z" /></svg>);

export default StockEntries;