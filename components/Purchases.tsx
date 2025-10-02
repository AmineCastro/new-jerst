
import React, { useState, useMemo } from 'react';
import type { MockData, PurchaseRecord, Species, Lot, StockItem, Provenance, Srs, Prestataire, Role, NotificationType } from '../types';
import Card from './shared/Card';
import Table from './shared/Table';
import type { Column } from './shared/Table';
import Modal from './shared/Modal';
import Spinner from './shared/Spinner';
import { addItem, updateItem, deleteItem } from '../services/apiService';

declare const html2canvas: any;
declare const jspdf: any;

interface PurchasesProps {
    data: MockData;
    reloadData: () => Promise<void>;
    currentUserRole: Role;
    showNotification: (notification: NotificationType) => void;
}

const srsIdMap: { [key: string]: string } = {
    'SRS Azrou': 'srs-01',
    'SRS Sidi Amira': 'srs-02',
    'SRS Chefchaouen': 'srs-03',
    'SRS Marrakech': 'srs-04',
};

interface DeliveryNoteData {
    purchase: PurchaseRecord;
    lot: Lot;
    species: Species;
    prestataire: Prestataire;
    srs: Srs;
    provenance: Provenance;
}

const BonDeLivraison: React.FC<{ data: DeliveryNoteData }> = ({ data }) => {
    return (
        <div className="p-8 border rounded-lg bg-white text-sm font-sans text-slate-800">
            {/* Header */}
            <div className="flex justify-between items-start mb-8">
                <div>
                    <h1 className="text-2xl font-bold tracking-wider">BON DE LIVRAISON</h1>
                    <p className="text-slate-500">Delivery Note</p>
                    <p className="mt-2">Date: {new Date(data.purchase.entryDate).toLocaleDateString('fr-FR')}</p>
                    <p>N° BL: BL-{data.purchase.id.replace('PREC-','').slice(0,7)}</p>
                </div>
                <div className="text-right">
                    <h2 className="text-xl font-bold text-rose-800">ANEF</h2>
                    <p className="text-xs">AGENCE NATIONALE DES EAUX ET FORETS</p>
                    <p className="text-xs">Station régionale des semences de {data.srs.name}</p>
                </div>
            </div>

            {/* Addresses */}
            <div className="grid grid-cols-2 gap-8 mb-8">
                <div>
                    <h3 className="font-semibold text-slate-500 border-b mb-2 pb-1">FOURNISSEUR</h3>
                    <p className="font-bold">{data.prestataire.name}</p>
                    <p>{data.prestataire.address}</p>
                    <p>Tél: {data.prestataire.phone}</p>
                </div>
                <div>
                    <h3 className="font-semibold text-slate-500 border-b mb-2 pb-1">CLIENT</h3>
                    <p className="font-bold">ANEF - Station régionale des semences de {data.srs.name}</p>
                    <p>Province: {data.srs.province}</p>
                    <p>DRANEF: {data.srs.dranef}</p>
                </div>
            </div>

            {/* Table */}
            <table className="w-full border-collapse text-left">
                <thead>
                    <tr className="bg-slate-100">
                        <th className="p-2 border-b-2 border-slate-200 font-semibold text-black">N° Lot</th>
                        <th className="p-2 border-b-2 border-slate-200 font-semibold text-black">Espèce</th>
                        <th className="p-2 border-b-2 border-slate-200 font-semibold text-black">Provenance</th>
                        <th className="p-2 border-b-2 border-slate-200 font-semibold text-right text-black">Quantité (Kg)</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td className="p-2 border-b border-slate-200 text-black">{data.lot.id}</td>
                        <td className="p-2 border-b border-slate-200 text-black">{data.species.commonName} ({data.species.scientificName})</td>
                        <td className="p-2 border-b border-slate-200 text-black">{data.provenance.name}</td>
                        <td className="p-2 border-b border-slate-200 text-right text-black">{data.purchase.quantityKg.toFixed(2)}</td>
                    </tr>
                </tbody>
            </table>

            {/* Footer */}
            <div className="grid grid-cols-2 gap-8 mt-16">
                <div className="text-center">
                    <p>Signature Fournisseur (Livré par):</p>
                    <div className="mt-2 h-20 border-b border-slate-300"></div>
                </div>
                <div className="text-center">
                    <p>Signature Client (Reçu par):</p>
                    <div className="mt-2 h-20 border-b border-slate-300"></div>
                    <p className="text-xs mt-1">(Nom, Qualité, Cachet et Signature)</p>
                </div>
            </div>
        </div>
    );
};


const Purchases: React.FC<PurchasesProps> = ({ data, reloadData, currentUserRole, showNotification }) => {
    const { purchaseRecords, species, prestataires, lots, srs, provenances } = data;
    const [searchTerm, setSearchTerm] = useState('');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [currentItem, setCurrentItem] = useState<Partial<PurchaseRecord> | null>(null);
    const [selectedGenus, setSelectedGenus] = useState('');
    const [selectedPurchaseForDoc, setSelectedPurchaseForDoc] = useState<DeliveryNoteData | null>(null);
    const [isExporting, setIsExporting] = useState(false);
    
    const { speciesMap, prestataireMap, provenanceMap, genera, speciesByGenus } = useMemo(() => {
        const speciesMap = new Map(species.map(s => [s.id, s]));
        const prestataireMap = new Map(prestataires.map(p => [p.id, p]));
        const provenanceMap = new Map(provenances.map(p => [p.id, p]));
        const genera = [...new Set(species.map(s => s.genus))].sort();
        const speciesByGenus = new Map<string, Species[]>();
        species.forEach(s => {
            const list = speciesByGenus.get(s.genus) || [];
            list.push(s);
            speciesByGenus.set(s.genus, list);
        });

        return { speciesMap, prestataireMap, provenanceMap, genera, speciesByGenus };
    }, [species, prestataires, provenances]);


    const filteredPurchases = useMemo(() => {
        return purchaseRecords.filter(p => {
            const searchTermLower = searchTerm.toLowerCase();
            const speciesName = speciesMap.get(p.speciesId)?.commonName || '';
            const prestataireName = prestataireMap.get(p.prestataireId)?.name || '';
            return (
                p.purchaseOrderNumber.toLowerCase().includes(searchTermLower) ||
                speciesName.toLowerCase().includes(searchTermLower) ||
                prestataireName.toLowerCase().includes(searchTermLower) ||
                p.lotId.toLowerCase().includes(searchTermLower)
            )
        });
    }, [purchaseRecords, searchTerm, speciesMap, prestataireMap]);

    const handleOpenModal = (purchaseRecordId?: string) => {
        if (purchaseRecordId) {
            const item = purchaseRecords.find(p => p.id === purchaseRecordId);
            if(item) {
                const species = speciesMap.get(item.speciesId);
                setSelectedGenus(species?.genus || '');
                setCurrentItem({ ...item });
            }
        } else {
            setSelectedGenus('');
            setCurrentItem({ purchaseType: 'Bon de commande' });
        }
        setIsModalOpen(true);
    };

    const handleCloseModal = () => {
        setIsModalOpen(false);
        setCurrentItem(null);
        setSelectedGenus('');
    };
    
    const handleDocumentView = (purchase: PurchaseRecord) => {
        const lot = data.lots.find(l => l.id === purchase.lotId);
        const species = data.species.find(s => s.id === purchase.speciesId);
        const prestataire = data.prestataires.find(p => p.id === purchase.prestataireId);
        const srs = data.srs.find(s => s.id === purchase.srsId);
        const provenance = data.provenances.find(p => p.id === purchase.provenanceId);

        if (lot && species && prestataire && srs && provenance) {
            setSelectedPurchaseForDoc({ purchase, lot, species, prestataire, srs, provenance });
        } else {
            const missing = [];
            if (!lot) missing.push("Lot");
            if (!species) missing.push("Espèce");
            if (!prestataire) missing.push("Prestataire");
            if (!srs) missing.push("SRS");
            if (!provenance) missing.push("Provenance");
            alert(`Données manquantes pour générer le document : ${missing.join(', ')}.`);
        }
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
            const canvas = await html2canvas(input, { scale: 2, useCORS: true });
            const imgData = canvas.toDataURL('image/png');
            
            const pdf = new jsPDF({ orientation: 'portrait', unit: 'px', format: 'a4' });

            const pdfWidth = pdf.internal.pageSize.getWidth();
            const imgProps= pdf.getImageProperties(imgData);
            const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
            
            pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
            pdf.save(`Bon_Livraison_${selectedPurchaseForDoc?.purchase.id}.pdf`);

        } catch (error) {
            console.error("Error generating PDF", error);
            alert("Une erreur est survenue lors de la génération du PDF.");
        } finally {
            setIsExporting(false);
        }
    };

    const handleSave = async () => {
        const isStationUser = currentUserRole !== 'Central SSP';
        
        if (!currentItem || !currentItem.purchaseType || !currentItem.purchaseOrderNumber || !currentItem.speciesId || !currentItem.prestataireId || !currentItem.quantityKg || !currentItem.entryDate || !currentItem.provenanceId) {
            showNotification({ type: 'error', message: "Veuillez remplir tous les champs obligatoires, y compris la provenance."});
            return;
        }

        try {
            if (currentItem.id) { // Editing
                const srsIdForUser = isStationUser && currentUserRole ? srsIdMap[currentUserRole] : currentItem.srsId;
                if (!srsIdForUser) throw new Error("Impossible de déterminer la station SRS.");
                
                const { id, ...purchaseUpdates} = { ...currentItem, srsId: srsIdForUser } as PurchaseRecord;
                await updateItem('purchaseRecords', id, purchaseUpdates);

                const lotUpdates = { quantityKg: purchaseUpdates.quantityKg, harvestDate: purchaseUpdates.entryDate, speciesId: purchaseUpdates.speciesId, srsId: purchaseUpdates.srsId, prestataireId: purchaseUpdates.prestataireId, provenanceId: purchaseUpdates.provenanceId };
                await updateItem('lots', purchaseUpdates.lotId, lotUpdates);
                showNotification({ type: 'success', message: 'Commande mise à jour.'});

            } else { // Adding
                const srsIdForUser = isStationUser && currentUserRole ? srsIdMap[currentUserRole] : undefined;
                if (!srsIdForUser) {
                    showNotification({ type: 'error', message: "Seuls les utilisateurs de station peuvent créer des commandes."});
                    return;
                }
                
                const { speciesId, entryDate, prestataireId, provenanceId, quantityKg } = currentItem;
                const year = String(new Date(entryDate!).getFullYear()).slice(-2);
                const provenance = provenanceMap.get(provenanceId!);
                if (!provenance) throw new Error("Provenance non valide.");

                const sanitizedProvCode = provenance.code.replace(/[^a-zA-Z0-9-]/g, '');
                const prefix = `A${year}-${sanitizedProvCode}`;
                let maxSeq = 0;
                lots.forEach(lot => {
                    if (lot.id.startsWith(prefix)) {
                        const seqStr = lot.id.split('-').pop();
                        const seq = seqStr ? parseInt(seqStr, 10) : 0;
                        if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
                    }
                });
                const newSeq = (maxSeq + 1).toString().padStart(3, '0');
                const newLotId = `${prefix}-${newSeq}`;

                const newLot: Lot = {
                    id: newLotId, quantityKg: quantityKg!, harvestYear: new Date(entryDate!).getFullYear(), harvestDate: entryDate!,
                    speciesId: speciesId!, srsId: srsIdForUser, prestataireId: prestataireId!, provenanceId: provenanceId!
                };
                
                const newPurchaseRecord: Omit<PurchaseRecord, 'id'> = {
                    ...currentItem, lotId: newLotId, srsId: srsIdForUser
                } as Omit<PurchaseRecord, 'id'>;
                
                await addItem('lots', newLot);
                await addItem('purchaseRecords', newPurchaseRecord);
                showNotification({ type: 'success', message: 'Nouvelle commande et lot créés.'});
            }
            await reloadData();
            handleCloseModal();

        } catch(error) {
            console.error("Failed to save purchase", error);
            showNotification({ type: 'error', message: 'Erreur lors de la sauvegarde.'});
        }
    };

    const handleDelete = async (purchaseRecordId: string) => {
        if (window.confirm('Êtes-vous sûr de vouloir supprimer cet achat ? Cette action supprimera aussi le lot associé.')) {
            try {
                const purchaseToDelete = purchaseRecords.find(p => p.id === purchaseRecordId);
                if (!purchaseToDelete) return;
                
                await deleteItem('purchaseRecords', purchaseRecordId);
                await deleteItem('lots', purchaseToDelete.lotId);

                showNotification({ type: 'info', message: 'Achat et lot associé supprimés.'});
                await reloadData();
            } catch(error) {
                 console.error("Failed to delete purchase", error);
                 showNotification({ type: 'error', message: 'Erreur lors de la suppression.'});
            }
        }
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setCurrentItem(prev => {
            if (!prev) return null;
            const updated = { ...prev, [name]: value };
            if (name === 'speciesId') {
                updated.provenanceId = '';
            }
            return updated;
        });
    };
    
    const handleGenusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        setSelectedGenus(e.target.value);
        setCurrentItem(prev => prev ? { ...prev, speciesId: '', provenanceId: '' } : null);
    };

    const columns: Column<PurchaseRecord>[] = [
        { Header: 'N° Commande', accessor: 'purchaseOrderNumber'},
        { Header: 'Type', accessor: 'purchaseType'},
        { Header: 'Prestataire', accessor: (row) => prestataireMap.get(row.prestataireId)?.name || 'N/A' },
        { Header: 'Espèce', accessor: (row) => speciesMap.get(row.speciesId)?.commonName || 'N/A' },
        { Header: 'Qté (Kg)', accessor: (row) => row.quantityKg.toFixed(2) },
        { Header: 'Date Entrée', accessor: 'entryDate' },
        { Header: 'ID Lot Généré', accessor: 'lotId' },
        {
            Header: 'Actions',
            accessor: 'id',
            Cell: ({ row }) => (
                <div className="flex space-x-2">
                     <button onClick={() => handleDocumentView(row)} className="text-emerald-600 hover:text-emerald-900" title="Bon de Livraison">
                        <DocumentIcon />
                    </button>
                    <button onClick={() => handleOpenModal(row.id)} className="text-blue-600 hover:text-blue-900" title="Modifier"><PencilIcon /></button>
                    <button onClick={() => handleDelete(row.id)} className="text-red-600 hover:text-red-900" title="Supprimer"><TrashIcon /></button>
                </div>
            )
        }
    ];

    const availableProvenances = useMemo(() => {
        if (!currentItem?.speciesId) return [];
        return provenances.filter(p => p.speciesId === currentItem.speciesId);
    }, [provenances, currentItem?.speciesId]);
    
    const isStationUser = currentUserRole !== 'Central SSP';

    return (
        <div className="space-y-6">
            <h1 className="text-3xl font-bold text-slate-800">Gestion des Commandes</h1>
            <Card>
                <div className="flex justify-between items-center mb-4">
                    <input
                        type="text"
                        placeholder="Rechercher par N°, espèce, prestataire..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full md:w-1/3 px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                    <button 
                        onClick={() => handleOpenModal()}
                        disabled={!isStationUser}
                        title={!isStationUser ? "Seuls les utilisateurs de station peuvent créer des commandes" : "Créer une nouvelle commande"}
                        className="px-4 py-2 bg-rose-600 text-white rounded-md hover:bg-rose-700 transition-colors shadow focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2 disabled:bg-slate-400 disabled:cursor-not-allowed">
                        Nouvelle Commande
                    </button>
                </div>
                <Table columns={columns} data={filteredPurchases} />
            </Card>

            {isModalOpen && currentItem && (
                <Modal isOpen={isModalOpen} onClose={handleCloseModal} title={currentItem.id ? 'Modifier la Commande' : 'Nouvelle Commande'}>
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label htmlFor="purchaseType" className="block text-sm font-medium text-slate-700">Type de Commande</label>
                                <select name="purchaseType" value={currentItem.purchaseType || 'Bon de commande'} onChange={handleInputChange} className="mt-1 block w-full input-field">
                                    <option>Bon de commande</option>
                                    <option>Marché</option>
                                </select>
                            </div>
                            <div>
                                <label htmlFor="purchaseOrderNumber" className="block text-sm font-medium text-slate-700">N° Commande</label>
                                <input type="text" name="purchaseOrderNumber" value={currentItem.purchaseOrderNumber || ''} onChange={handleInputChange} className="mt-1 block w-full input-field"/>
                            </div>
                        </div>
                        <div>
                            <label htmlFor="prestataireId" className="block text-sm font-medium text-slate-700">Prestataire</label>
                            <select name="prestataireId" value={currentItem.prestataireId || ''} onChange={handleInputChange} className="mt-1 block w-full input-field">
                                <option value="">Sélectionner un prestataire</option>
                                {prestataires.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                            </select>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700">Genre</label>
                                <select value={selectedGenus} onChange={handleGenusChange} className="mt-1 block w-full input-field">
                                    <option value="">Sélectionner un genre</option>
                                    {genera.map(g => <option key={g} value={g}>{g}</option>)}
                                </select>
                            </div>
                            <div>
                                <label htmlFor="speciesId" className="block text-sm font-medium text-slate-700">Espèce</label>
                                <select name="speciesId" value={currentItem.speciesId || ''} onChange={handleInputChange} disabled={!selectedGenus} className="mt-1 block w-full input-field disabled:bg-slate-50">
                                    <option value="">Sélectionner une espèce</option>
                                    {selectedGenus && speciesByGenus.get(selectedGenus)?.map(s => <option key={s.id} value={s.id}>{s.commonName}</option>)}
                                </select>
                            </div>
                        </div>
                        <div>
                            <label htmlFor="provenanceId" className="block text-sm font-medium text-slate-700">Provenance</label>
                            <select name="provenanceId" value={currentItem.provenanceId || ''} onChange={handleInputChange} disabled={!currentItem.speciesId} className="mt-1 block w-full input-field disabled:bg-slate-50">
                                <option value="">Sélectionner une provenance</option>
                                {availableProvenances.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                            </select>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label htmlFor="quantityKg" className="block text-sm font-medium text-slate-700">Quantité (Kg)</label>
                                <input type="number" name="quantityKg" value={currentItem.quantityKg || ''} onChange={handleInputChange} className="mt-1 block w-full input-field"/>
                            </div>
                            <div>
                                <label htmlFor="entryDate" className="block text-sm font-medium text-slate-700">Date d'entrée</label>
                                <input type="date" name="entryDate" value={currentItem.entryDate || ''} onChange={handleInputChange} className="mt-1 block w-full input-field"/>
                            </div>
                        </div>

                        <div className="flex justify-end space-x-3 pt-4">
                            <button onClick={handleCloseModal} className="px-4 py-2 bg-slate-200 text-slate-800 rounded-md hover:bg-slate-300">Annuler</button>
                            <button onClick={handleSave} className="px-4 py-2 bg-rose-600 text-white rounded-md hover:bg-rose-700">Sauvegarder</button>
                        </div>
                    </div>
                </Modal>
            )}
            
            {selectedPurchaseForDoc && (
                <Modal isOpen={!!selectedPurchaseForDoc} onClose={() => setSelectedPurchaseForDoc(null)} title="Bon de Livraison">
                    <div className="space-y-4">
                        <div className="flex justify-end no-print">
                            <button onClick={exportToPdf} disabled={isExporting} className="px-4 py-2 bg-slate-700 text-white font-semibold rounded-md hover:bg-slate-800 flex items-center disabled:bg-slate-400">
                                {isExporting ? <Spinner /> : <DocumentIcon />} 
                                <span className="ml-2">{isExporting ? 'Exportation...' : 'Exporter en PDF'}</span>
                            </button>
                        </div>
                        <div id="document-to-print" className="print-area">
                           <BonDeLivraison data={selectedPurchaseForDoc} />
                        </div>
                    </div>
                </Modal>
            )}

        </div>
    );
};

const PencilIcon = () => (<svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path d="M17.414 2.586a2 2 0 00-2.828 0L7 10.172V13h2.828l7.586-7.586a2 2 0 000-2.828z" /><path fillRule="evenodd" d="M2 6a2 2 0 012-2h4a1 1 0 010 2H4v10h10v-4a1 1 0 112 0v4a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" clipRule="evenodd" /></svg>);
const TrashIcon: React.FC<{ size?: number }> = ({ size = 5 }) => (<svg xmlns="http://www.w3.org/2000/svg" className={`h-${size} w-${size}`} viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" /></svg>);
const DocumentIcon = () => (<svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4zm2 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 3a1 1 0 100 2h6a1 1 0 100-2H7z" clipRule="evenodd" /></svg>);

export default Purchases;
