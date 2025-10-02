
import React, { useState, useMemo } from 'react';
import type { MockData, Distribution, Species, Role, StockItem, SeedRequest, Lot, Srs, Provenance, Region, SeedStand, QualityCheck, NotificationType } from '../types';
import Card from './shared/Card';
import Table from './shared/Table';
import type { Column } from './shared/Table';
import Modal from './shared/Modal';
import Spinner from './shared/Spinner';
import { updateItem, addItems } from '../services/apiService';

declare const html2canvas: any;
declare const jspdf: any;


interface StockExitsProps {
    data: MockData;
    reloadData: () => Promise<void>;
    currentUserRole: Role;
    showNotification: (notification: NotificationType) => void;
}

interface DocumentData {
    lot: Lot;
    distribution: Distribution;
    species: Species;
    srs: Srs;
    provenance: { name: string; region: string };
    latestQc: QualityCheck | null;
    germsPerKg: number | null;
}


const srsIdMap: { [key: string]: string } = {
    'SRS Azrou': 'srs-01',
    'SRS Sidi Amira': 'srs-02',
    'SRS Chefchaouen': 'srs-03',
    'SRS Marrakech': 'srs-04',
};

// --- Certificate Row Helper ---
const CertificateRow: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
    <div className="flex border-b border-slate-200 py-2">
        <p className="w-1/3 font-semibold text-slate-600">{label} :</p>
        <p className="w-2/3 text-slate-800 font-medium">{value || ''}</p>
    </div>
);


// --- Certificate Component ---
const CertificateOfOrigin: React.FC<{ data: DocumentData }> = ({ data }) => {
    const { lot, distribution, species, srs, provenance, latestQc, germsPerKg } = data;

    return (
        <div className="p-8 border rounded-lg bg-white text-sm font-serif text-slate-800" style={{ fontFamily: 'Times New Roman, serif' }}>
            <div className="text-center mb-8">
                <h1 className="text-2xl font-bold tracking-wider">ANEF</h1>
                <p className="text-xs">الوكالة الوطنية للمياه والغابات</p>
                <p className="text-xs">AGENCE NATIONALE DES EAUX ET FORETS</p>
            </div>

            <div className="mb-8">
                <p className="text-left font-semibold">Station régionale des semences de {srs.name}</p>
                <h2 className="text-center text-lg font-bold underline underline-offset-4 decoration-2 mt-4">Certificat d'origine des semences</h2>
            </div>

            <div className="space-y-1">
                <CertificateRow label="N° du lot" value={lot.id} />
                <CertificateRow label="Espèce" value={species.scientificName} />
                <CertificateRow label="Provenance" value={provenance.name} />
                <CertificateRow label="Région de provenance" value={provenance.region} />
                <CertificateRow label="Altitude" value={""} />
                <CertificateRow label="Année de récolte" value={lot.harvestYear} />
                <CertificateRow label="Faculté germinative" value={latestQc?.germinationRate ? `${latestQc.germinationRate}%` : null} />
                <CertificateRow label="Nombre de germe vivant au kilo" value={germsPerKg?.toLocaleString() || null} />
                <CertificateRow label="Poids de 1000 graines" value={latestQc?.thousandSeedWeight ? `${latestQc.thousandSeedWeight} g` : null} />
                <CertificateRow label="Sortie de chambre froide" value={new Date(distribution.distributionDate).toLocaleDateString('fr-FR')} />
                <CertificateRow label="Poids (kg)" value={`${distribution.quantityKg.toFixed(2)} Kg`} />
            </div>
            
            <div className="mt-12 flex justify-between items-end">
                <div>
                    <p>{srs.name}, le {new Date(distribution.distributionDate).toLocaleDateString('fr-FR')}</p>
                </div>
                <div className="text-center">
                    <p className="font-semibold">Signé : le Chef de la Station</p>
                    <p className="mt-4 italic">Chargé(e) de la Station Régionale des Semences de {srs.name}</p>
                    <div className="mt-2 h-16 w-48 border border-dashed border-slate-300 flex items-center justify-center">
                        <span className="text-slate-400 text-xs">(Signature & Cachet)</span>
                    </div>
                </div>
            </div>
        </div>
    );
};

// --- Acknowledgement of Receipt Component ---
const AcknowledgementOfReceipt: React.FC<{ data: DocumentData }> = ({ data }) => {
    const { lot, distribution, species, srs, latestQc } = data;
    return (
       <div className="p-8 border rounded-lg bg-white text-sm font-sans text-slate-800">
            {/* Header */}
            <div className="text-center mb-4 border-b-2 pb-2">
                <h1 className="text-2xl font-bold tracking-wider">ANEF</h1>
                <p className="text-xs">الوكالة الوطنية للمياه والغابات</p>
                <p className="text-xs">AGENCE NATIONALE DES EAUX ET FORETS</p>
            </div>
            
            {/* Sub-header */}
            <div className="mb-4">
                <p className="font-semibold">Station régionale des semences de {srs.name}</p>
                <p>N° __________ /DRRCE/DR/SSP/SRS-R</p> {/* Placeholder for number */}
            </div>
            
            {/* Title */}
            <h2 className="text-center text-lg font-bold underline underline-offset-4 decoration-1 my-6">ACCUSE DE RECEPTION</h2>

            {/* Body */}
            <p className="mb-2"><strong>Objet :</strong> Semences Forestières</p>
            <p className="mb-4">
                Je soussigné ..................................................................... accuse réceptionner de la station régionale des semences de {srs.name} les lots de graines suivants :
            </p>
            
            {/* Table */}
            <table className="w-full border-collapse border border-slate-400 text-xs text-center">
                <thead>
                    <tr className="border border-slate-400 bg-slate-50">
                        <th className="border border-slate-400 p-1 font-semibold text-black">N° SGP</th>
                        <th className="border border-slate-400 p-1 font-semibold text-black">Espèce</th>
                        <th className="border border-slate-400 p-1 font-semibold text-black">Provenance</th>
                        <th className="border border-slate-400 p-1 font-semibold text-black">Qté kg</th>
                        <th className="border border-slate-400 p-1 font-semibold text-black">Date dernier essai</th>
                        <th className="border border-slate-400 p-1 font-semibold text-black" style={{lineHeight: 1.2}}>% germination<br/>Sur sable</th>
                        <th className="border border-slate-400 p-1 font-semibold text-black">observations</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td className="border border-slate-400 p-1 h-6 text-black">{lot.id}</td>
                        <td className="border border-slate-400 p-1 h-6 text-black">{species.scientificName}</td>
                        <td className="border border-slate-400 p-1 h-6 text-black">{data.provenance.name}</td>
                        <td className="border border-slate-400 p-1 h-6 text-black">{distribution.quantityKg}</td>
                        <td className="border border-slate-400 p-1 h-6 text-black">{latestQc?.date ? new Date(latestQc.date).toLocaleDateString('fr-FR') : 'N/A'}</td>
                        <td className="border border-slate-400 p-1 h-6 text-black">{latestQc?.germinationRate ? `${latestQc.germinationRate}%` : 'N/A'}</td>
                        <td className="border border-slate-400 p-1 h-6 text-black"></td>
                    </tr>
                    {/* Empty rows to match the document */}
                    {[...Array(6)].map((_, i) => (
                        <tr key={i}>
                            <td className="border border-slate-400 p-1 h-6"></td>
                            <td className="border border-slate-400 p-1 h-6"></td>
                            <td className="border border-slate-400 p-1 h-6"></td>
                            <td className="border border-slate-400 p-1 h-6"></td>
                            <td className="border border-slate-400 p-1 h-6"></td>
                            <td className="border border-slate-400 p-1 h-6"></td>
                            <td className="border border-slate-400 p-1 h-6"></td>
                        </tr>
                    ))}
                </tbody>
            </table>
            
            {/* Footer */}
            <div className="mt-8">
                <p><strong>Destinées aux besoins :</strong> {distribution.destination}</p>
            </div>
            <div className="mt-8 flex justify-between items-start">
                <div className="w-1/2 space-y-4">
                    <p><strong>Date :</strong> .........................................................</p>
                    <div>
                        <p><strong>Nom et qualité du réceptionnaire :</strong></p>
                        <p className="mt-2">....................................................................</p>
                        <p className="mt-2">....................................................................</p>
                    </div>
                </div>
                <div className="w-1/2 flex justify-center items-center pt-4">
                     <div className="h-24 w-24 border-2 border-dashed border-slate-400 rounded-full flex items-center justify-center">
                        <span className="text-slate-400 text-xs">(Cachet)</span>
                    </div>
                </div>
            </div>
        </div>
    );
};


// --- Pending Requests Card Component ---
const PendingRequestsCard: React.FC<{
    requests: SeedRequest[];
    speciesMap: Map<string, Species>;
    onProcessRequest: (request: SeedRequest) => void;
}> = ({ requests, speciesMap, onProcessRequest }) => (
    <Card>
        <h2 className="text-xl font-semibold text-slate-700 mb-4">Demandes de Semences en Attente</h2>
        {requests.length > 0 ? (
            <ul className="space-y-3 max-h-60 overflow-y-auto pr-2">
                {requests.map(req => (
                    <li key={req.id} className="p-3 bg-slate-50 rounded-lg flex justify-between items-center text-sm">
                        <div>
                            <p className="font-bold text-slate-800">{speciesMap.get(req.speciesId)?.commonName || 'Inconnu'}</p>
                            <p className="text-slate-500">{req.province} (Contrat: {req.supplyContract})</p>
                            <div className="mt-2">
                                {(() => {
                                    const statusColor = { 'Nouveau': 'bg-yellow-100 text-yellow-800', 'Validé': 'bg-blue-100 text-blue-800' }[req.status] || 'bg-slate-100 text-slate-800';
                                    return <span className={`inline-block px-2 py-1 text-xs font-medium rounded-full ${statusColor}`}>{req.status}</span>;
                                })()}
                            </div>
                        </div>
                        <div className="text-right">
                            <p className="font-semibold text-rose-600">{req.calculatedSeedQuantityKg} kg</p>
                            <button
                                onClick={() => onProcessRequest(req)}
                                className="mt-2 px-3 py-1 bg-emerald-100 text-emerald-800 text-xs font-semibold rounded-md hover:bg-emerald-200"
                            >
                                Traiter
                            </button>
                        </div>
                    </li>
                ))}
            </ul>
        ) : (
            <p className="text-center text-slate-500 py-4">Aucune demande en attente.</p>
        )}
    </Card>
);


const StockExits: React.FC<StockExitsProps> = ({ data, reloadData, currentUserRole, showNotification }) => {
    const { distributions: allDistributions, stockItems, species, seedRequests, lots, srs, provenances, regions, seedStands, qualityChecks, prestataires } = data;
    const [searchTerm, setSearchTerm] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [currentItem, setCurrentItem] = useState<Partial<Distribution> | null>(null);

    const [selectedDistributionData, setSelectedDistributionData] = useState<DocumentData | null>(null);
    const [documentView, setDocumentView] = useState<'certificate' | 'receipt'>('certificate');
    const [isExporting, setIsExporting] = useState(false);
    
    const [processingRequest, setProcessingRequest] = useState<SeedRequest | null>(null);
    
    const { stockItemMap, speciesMap, lotMap, srsMap, provenanceMap, seedStandMap, regionMap, latestQcMap } = useMemo(() => {
        const stockItemMap = new Map(stockItems.map(s => [s.id, s]));
        const speciesMap = new Map(species.map(s => [s.id, s]));
        const lotMap = new Map(lots.map(l => [l.id, l]));
        const srsMap = new Map(srs.map(s => [s.id, s]));
        const provenanceMap = new Map(provenances.map(p => [p.id, p]));
        const seedStandMap = new Map(seedStands.map(ss => [ss.id, ss]));
        const regionMap = new Map(regions.map(r => [r.id, r]));

        const latestQcMap = new Map<string, QualityCheck>();
        qualityChecks.forEach(qc => {
            if (!latestQcMap.has(qc.lotId) || new Date(qc.date) > new Date(latestQcMap.get(qc.lotId)!.date)) {
                latestQcMap.set(qc.lotId, qc);
            }
        });

        return { stockItemMap, speciesMap, lotMap, srsMap, provenanceMap, seedStandMap, regionMap, latestQcMap };
    }, [stockItems, species, lots, srs, provenances, regions, seedStands, qualityChecks]);

    const pendingRequests = useMemo(() => {
        return seedRequests.filter(req => ['Nouveau', 'Validé'].includes(req.status))
            .sort((a,b) => new Date(a.requestDate).getTime() - new Date(b.requestDate).getTime());
    }, [seedRequests]);

    const visibleDistributions = useMemo(() => {
        if (currentUserRole === 'Central SSP') {
            return allDistributions;
        }
        const srsId = srsIdMap[currentUserRole!];
        if (!srsId) return [];
        const relevantStockItemIds = new Set(stockItems.filter(item => item.srsId === srsId).map(item => item.id));
        return allDistributions.filter(dist => relevantStockItemIds.has(dist.stockItemId));
    }, [allDistributions, stockItems, currentUserRole]);

    const filteredDistributions = useMemo(() => {
        return visibleDistributions.filter(dist => {
            const stockItem = stockItemMap.get(dist.stockItemId);
            const species = stockItem ? speciesMap.get(stockItem.speciesId) : null;
            const searchTermLower = searchTerm.toLowerCase();

            const matchesSearch = (
                dist.id.toLowerCase().includes(searchTermLower) ||
                (stockItem && stockItem.lotId.toLowerCase().includes(searchTermLower)) ||
                (species && species.commonName.toLowerCase().includes(searchTermLower)) ||
                dist.destination.toLowerCase().includes(searchTermLower)
            );

            const distDate = new Date(dist.distributionDate);
            const start = startDate ? new Date(startDate) : null;
            const end = endDate ? new Date(endDate) : null;
            if(start) start.setHours(0,0,0,0);
            if(end) end.setHours(23, 59, 59, 999);

            const matchesDate = (!start || distDate >= start) && (!end || distDate <= end);

            return matchesSearch && matchesDate;
        });
    }, [visibleDistributions, searchTerm, startDate, endDate, stockItemMap, speciesMap]);


    const handleOpenModal = (item: Distribution | null = null) => {
        setCurrentItem(item ? { ...item } : {});
        setIsModalOpen(true);
    };

    const handleCloseModal = () => {
        setIsModalOpen(false);
        setCurrentItem(null);
    };
    
     const handleProcessRequest = (request: SeedRequest) => {
        setProcessingRequest(request);
    };

    const handleConfirmProcess = async () => {
        if (!processingRequest) return;

        const { id, speciesId, calculatedSeedQuantityKg, province, entrepreneurId, supplyContract } = processingRequest;
        
        const targetSrs = srs.find(s => s.province === province);
        if (!targetSrs) {
            showNotification({ type: 'error', message: `Aucune SRS trouvée pour la province ${province}.` });
            return;
        }

        const availableStockForSpecies = stockItems
            .filter(item => item.srsId === targetSrs.id && item.speciesId === speciesId && item.quantityKg > 0)
            .sort((a, b) => new Date(a.entryDate).getTime() - new Date(b.entryDate).getTime());

        const totalAvailable = availableStockForSpecies.reduce((sum, item) => sum + item.quantityKg, 0);

        if (totalAvailable < calculatedSeedQuantityKg) {
            showNotification({ type: 'error', message: `Stock insuffisant. Requis: ${calculatedSeedQuantityKg} kg, Disponible: ${totalAvailable.toFixed(2)} kg.` });
            setProcessingRequest(null);
            return;
        }

        let remainingQtyToDeduct = calculatedSeedQuantityKg;
        const distributionsToCreate: Omit<Distribution, 'id'>[] = [];
        const stockUpdates: Promise<any>[] = [];

        for (const stockItem of availableStockForSpecies) {
            if (remainingQtyToDeduct <= 0) break;
            const qtyToDeduct = Math.min(stockItem.quantityKg, remainingQtyToDeduct);
            const newQuantity = stockItem.quantityKg - qtyToDeduct;
            
            stockUpdates.push(updateItem('stockItems', stockItem.id, { quantityKg: newQuantity }));
            
            const entrepreneur = prestataires.find(p => p.id === entrepreneurId);
            distributionsToCreate.push({
                stockItemId: stockItem.id,
                quantityKg: qtyToDeduct,
                destination: `Entrepreneur: ${entrepreneur?.name || 'Inconnu'} (Contrat: ${supplyContract})`,
                distributionDate: new Date().toISOString().split('T')[0],
            });
            remainingQtyToDeduct -= qtyToDeduct;
        }

        try {
            await Promise.all(stockUpdates);
            if(distributionsToCreate.length > 0) {
                await addItems('distributions', distributionsToCreate);
            }
            await updateItem('seedRequests', id, { status: 'Traité' });
            
            showNotification({ message: 'Demande traitée, stock déduit et distribution enregistrée avec succès.', type: 'success'});
            await reloadData();
        } catch(error) {
            console.error("Error processing request:", error);
            showNotification({ message: "Erreur lors du traitement de la demande.", type: 'error' });
        } finally {
            setProcessingRequest(null);
        }
    };

    const handleGenerateDocument = (dist: Distribution) => {
        const stockItem = stockItemMap.get(dist.stockItemId);
        if (!stockItem) return;
        const lot = lotMap.get(stockItem.lotId);
        if (!lot) return;
        const species = speciesMap.get(stockItem.speciesId);
        if (!species) return;
        const srs = srsMap.get(stockItem.srsId);
        if (!srs) return;

        let provenanceName = 'N/A';
        let regionName = 'N/A';
        
        if(lot.provenanceId) {
            const provenance = provenanceMap.get(lot.provenanceId);
            if(provenance) {
                provenanceName = provenance.name;
                const region = regionMap.get(provenance.regionId);
                if(region) regionName = region.name;
            }
        } else if (lot.seedStandId) {
            const seedStand = seedStandMap.get(lot.seedStandId);
            if(seedStand) {
                const regionId = data.seedStands.find(ss => ss.id === lot.seedStandId)?.regionId;
                if(regionId) {
                     const region = regionMap.get(regionId);
                     if(region) regionName = region.name;
                }
                provenanceName = seedStand.name; // Use seed stand name as provenance for harvests
            }
        }

        const latestQc = latestQcMap.get(lot.id) || null;
        let germsPerKg = null;
        if (latestQc?.germinationRate && latestQc?.thousandSeedWeight) {
            germsPerKg = (latestQc.germinationRate / 100) * (1000 / (latestQc.thousandSeedWeight / 1000));
        }

        setSelectedDistributionData({
            lot,
            distribution: dist,
            species,
            srs,
            provenance: { name: provenanceName, region: regionName },
            latestQc,
            germsPerKg
        });
    };
    
    const exportToPdf = async () => {
        const input = document.getElementById('document-to-print');
        if (!input) {
            alert("Erreur: Impossible de trouver le document à exporter.");
            return;
        }
        setIsExporting(true);
        try {
            const { jsPDF } = jspdf;
            const canvas = await html2canvas(input, { scale: 2 });
            const imgData = canvas.toDataURL('image/png');
            const pdf = new jsPDF({ orientation: 'portrait', unit: 'px', format: 'a4' });
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const imgProps= pdf.getImageProperties(imgData);
            const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
            pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
            pdf.save(`${documentView}_${selectedDistributionData?.distribution.id}.pdf`);
        } catch (error) {
            console.error("Error generating PDF", error);
        } finally {
            setIsExporting(false);
        }
    };


    const columns: Column<Distribution>[] = [
        { Header: 'ID Sortie', accessor: 'id' },
        { Header: 'ID Lot', accessor: (row) => stockItemMap.get(row.stockItemId)?.lotId || 'N/A' },
        { Header: 'Espèce', accessor: (row) => speciesMap.get(stockItemMap.get(row.stockItemId)?.speciesId || '')?.commonName || 'N/A' },
        { Header: 'Quantité (kg)', accessor: 'quantityKg' },
        { Header: 'Destination', accessor: 'destination' },
        { Header: 'Date Sortie', accessor: 'distributionDate' },
        {
            Header: 'Actions',
            accessor: 'id',
            Cell: ({ row }) => (
                <div className="flex space-x-2">
                    <button onClick={() => handleGenerateDocument(row)} className="text-emerald-600 hover:text-emerald-900" title="Générer Document">
                        <DocumentIcon />
                    </button>
                </div>
            )
        }
    ];

    return (
        <div className="space-y-6">
            <h1 className="text-3xl font-bold text-slate-800">Sorties de Stock</h1>
            
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2">
                    <Card>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-4 items-end">
                            <div className="lg:col-span-2">
                                <label htmlFor="search" className="block text-sm font-medium text-slate-700">Rechercher</label>
                                <input
                                    id="search"
                                    type="text"
                                    placeholder="ID, Lot, Espèce, Destination..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-rose-500"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label htmlFor="startDate" className="block text-sm font-medium text-slate-700">De</label>
                                    <input id="startDate" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-md"/>
                                </div>
                                <div>
                                    <label htmlFor="endDate" className="block text-sm font-medium text-slate-700">À</label>
                                    <input id="endDate" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-md"/>
                                </div>
                            </div>
                        </div>
                        <Table columns={columns} data={filteredDistributions} />
                    </Card>
                </div>

                <div className="lg:col-span-1">
                    <PendingRequestsCard 
                        requests={pendingRequests}
                        speciesMap={speciesMap}
                        onProcessRequest={handleProcessRequest}
                    />
                </div>
            </div>
            
            {processingRequest && (
                <Modal isOpen={!!processingRequest} onClose={() => setProcessingRequest(null)} title="Confirmer le Traitement de la Demande">
                    <div className="space-y-4">
                        <p>Vous êtes sur le point de traiter la demande suivante :</p>
                        <div className="p-4 bg-slate-100 rounded-lg">
                            <p><strong>Espèce:</strong> {speciesMap.get(processingRequest.speciesId)?.commonName}</p>
                            <p><strong>Quantité:</strong> {processingRequest.calculatedSeedQuantityKg} kg</p>
                            <p><strong>Province:</strong> {processingRequest.province}</p>
                        </div>
                        <p className="font-semibold text-red-600">Cette action déduira la quantité du stock disponible et mettra à jour le statut de la demande à "Traité". Êtes-vous sûr de vouloir continuer ?</p>
                        <div className="flex justify-end space-x-3 pt-4">
                            <button onClick={() => setProcessingRequest(null)} className="px-4 py-2 bg-slate-200 text-slate-800 rounded-md hover:bg-slate-300">Annuler</button>
                            <button onClick={handleConfirmProcess} className="px-4 py-2 bg-rose-600 text-white rounded-md hover:bg-rose-700">Confirmer et Traiter</button>
                        </div>
                    </div>
                </Modal>
            )}

            {selectedDistributionData && (
                <Modal isOpen={!!selectedDistributionData} onClose={() => setSelectedDistributionData(null)} title="Générer un Document">
                     <div className="space-y-4">
                        <div className="flex justify-between items-center no-print">
                             <div className="flex space-x-2">
                                <button onClick={() => setDocumentView('certificate')} className={`px-3 py-1.5 text-sm rounded-md ${documentView === 'certificate' ? 'bg-rose-600 text-white' : 'bg-slate-200'}`}>Certificat d'Origine</button>
                                <button onClick={() => setDocumentView('receipt')} className={`px-3 py-1.5 text-sm rounded-md ${documentView === 'receipt' ? 'bg-rose-600 text-white' : 'bg-slate-200'}`}>Accusé de Réception</button>
                            </div>
                            <button onClick={exportToPdf} disabled={isExporting} className="px-4 py-2 bg-slate-700 text-white font-semibold rounded-md hover:bg-slate-800 flex items-center disabled:bg-slate-400">
                                {isExporting ? <Spinner /> : <PdfIcon className="mr-2"/>} {isExporting ? 'Exportation...' : 'Exporter en PDF'}
                            </button>
                        </div>
                        <div id="document-to-print" className="print-area">
                           {documentView === 'certificate' ? <CertificateOfOrigin data={selectedDistributionData} /> : <AcknowledgementOfReceipt data={selectedDistributionData} />}
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
};

// --- ICONS ---
const DocumentIcon = () => (<svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clipRule="evenodd" /></svg>);
const PdfIcon: React.FC<{className?: string}> = ({ className }) => (<svg xmlns="http://www.w3.org/2000/svg" className={`h-5 w-5 ${className}`} viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M4 2a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2V4a2 2 0 00-2-2H4zm3 4a1 1 0 011-1h.5a1 1 0 011 1v.5a.5.5 0 00.5.5h1a.5.5 0 00.5-.5V7a1 1 0 112 0v.5a.5.5 0 00.5.5h.5a1 1 0 110 2h-1.5a1.5 1.5 0 010-3H8a1 1 0 011-1h.5a1 1 0 110 2H8a1 1 0 01-1-1V7zm5 0a1 1 0 011-1h1a1 1 0 110 2h-1a1 1 0 01-1-1zM7 11a1 1 0 100 2h6a1 1 0 100-2H7z" clipRule="evenodd" /></svg>);

export default StockExits;
