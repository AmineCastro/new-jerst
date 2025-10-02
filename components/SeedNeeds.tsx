


import React, { useState, useEffect, useMemo } from 'react';
import type { MockData, SeedRequest, Species, Role, NotificationType, StockItem, Distribution, Prestataire, Srs } from '../types';
import Card from './shared/Card';
import Table from './shared/Table';
import type { Column } from './shared/Table';
import Modal from './shared/Modal';
// FIX: Imported apiService functions to handle data mutations.
import { addItem, addItems, updateItem, deleteItem } from '../services/apiService';


interface SeedRequestsProps {
    data: MockData;
    // FIX: Changed setData to reloadData to refetch data from the server after mutations.
    reloadData: () => Promise<void>;
    currentUserRole: Role;
    showNotification: (notification: NotificationType) => void;
}

const srsInfoMap: { [key: string]: { province: string } } = {
    'SRS Azrou': { province: 'Ifrane' },
    'SRS Sidi Amira': { province: 'Essaouira' },
    'SRS Chefchaouen': { province: 'Chefchaouen' },
    'SRS Marrakech': { province: 'Marrakech' },
};

const DRANEFS = [
    "ORIENTAL",
    "TANGER TETOAUEN EL HOUCELIMA",
    "MERRAKECH SAFI",
    "RABAT SALE KENITRA",
    "FES MEKNES",
    "SOUS MASSA",
    "GUELMIM OUED NOUN",
    "LAAYOUNE SAKIA LHAMRA",
    "DAKHELA OUED DAHAB",
    "BENI MELAL KHENIFRA",
];

const dranefProvinces: Record<string, string[]> = {
    "ORIENTAL": ["Oujda", "Taourirt", "Figuig", "Jerada", "Driouch", "Nador", "Berkane", "Guercif"],
    "TANGER TETOAUEN EL HOUCELIMA": ["Tanger-Assilah", "Tétouan", "Al Hoceima", "Chefchaouen", "Larache", "M'diq-Fnideq", "Ouezzane", "Fahs-Anjra"],
    "MERRAKECH SAFI": ["Marrakech", "Safi", "Essaouira", "Chichaoua", "Al Haouz", "Kelaat Sraghna", "Rehamna", "Youssoufia"],
    "RABAT SALE KENITRA": ["Rabat", "Salé", "Kénitra", "Skhirat-Témara", "Khemisset", "Sidi Kacem", "Sidi Slimane"],
    "FES MEKNES": ["Fès", "Meknès", "Ifrane", "El Hajeb", "Sefrou", "Moulay Yacoub", "Boulemane", "Taza", "Taounate"],
    "SOUS MASSA": ["Agadir-Ida Ou Tanane", "Inezgane-Aït Melloul", "Chtouka-Aït Baha", "Taroudant", "Tiznit", "Tata"],
    "GUELMIM OUED NOUN": ["Guelmim", "Assa-Zag", "Sidi Ifni", "Tan-Tan"],
    "LAAYOUNE SAKIA LHAMRA": ["Laâyoune", "Boujdour", "Tarfaya", "Es-Semara"],
    "DAKHELA OUED DAHAB": ["Oued Ed-Dahab", "Aousserd"],
    "BENI MELAL KHENIFRA": ["Beni Mellal", "Khénifra", "Khouribga", "Azilal", "Fquih Ben Salah"],
};

const SeedRequests: React.FC<SeedRequestsProps> = ({ data, reloadData, currentUserRole, showNotification }) => {
    const { seedRequests: allRequests, species, stockItems, distributions, prestataires, srs } = data;
    const [searchTerm, setSearchTerm] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [currentItem, setCurrentItem] = useState<Partial<SeedRequest> | null>(null);
    const [selectedGenus, setSelectedGenus] = useState('');
    const [availableStock, setAvailableStock] = useState<number | null>(null);
    
    useEffect(() => {
        if (isModalOpen && currentItem?.province && currentItem?.speciesId) {
            const targetSrs = srs.find(s => s.province === currentItem.province);
            if (targetSrs) {
                const stock = stockItems
                    .filter(item => item.srsId === targetSrs.id && item.speciesId === currentItem.speciesId)
                    .reduce((sum, item) => sum + item.quantityKg, 0);
                setAvailableStock(stock);
            } else {
                setAvailableStock(0);
            }
        } else {
            setAvailableStock(null);
        }
    }, [isModalOpen, currentItem?.province, currentItem?.speciesId, srs, stockItems]);
    
    const { speciesMap, genera, speciesByGenus } = useMemo(() => {
        const speciesMap = new Map(species.map(s => [s.id, s]));
        const genera = [...new Set(species.map(s => s.genus))].sort();
        const speciesByGenus = new Map<string, Species[]>();
        species.forEach(s => {
            const list = speciesByGenus.get(s.genus) || [];
            list.push(s);
            speciesByGenus.set(s.genus, list);
        });
        return { speciesMap, genera, speciesByGenus };
    }, [species]);

    const visibleRequests = useMemo(() => {
        if (currentUserRole === 'Central SSP') {
            return allRequests;
        }
        const roleInfo = srsInfoMap[currentUserRole!];
        if (!roleInfo) return [];
        return allRequests.filter(req => req.province === roleInfo.province);
    }, [allRequests, currentUserRole]);
    
    const filteredRequests = useMemo(() => {
        return visibleRequests.filter(req => {
            const species = speciesMap.get(req.speciesId);
            const searchTermLower = searchTerm.toLowerCase();

            const matchesSearch = (
                req.id.toLowerCase().includes(searchTermLower) ||
                (species && species.commonName.toLowerCase().includes(searchTermLower)) ||
                req.dranef.toLowerCase().includes(searchTermLower) ||
                req.province.toLowerCase().includes(searchTermLower) ||
                req.supplyContract.toLowerCase().includes(searchTermLower) ||
                req.status.toLowerCase().includes(searchTermLower)
            );

            const request = new Date(req.requestDate);
            const start = startDate ? new Date(startDate) : null;
            const end = endDate ? new Date(endDate) : null;
            if(start) start.setHours(0,0,0,0);
            if(end) end.setHours(23, 59, 59, 999);

            const matchesDate = (!start || request >= start) && (!end || request <= end);

            return matchesSearch && matchesDate;
        });
    }, [visibleRequests, searchTerm, startDate, endDate, speciesMap]);

    const handleOpenModal = (req: SeedRequest | null = null) => {
        if(req) {
            const species = speciesMap.get(req.speciesId);
            setSelectedGenus(species?.genus || '');
            setCurrentItem({ ...req });
        } else {
            setSelectedGenus('');
            const newItem: Partial<SeedRequest> = { status: 'Nouveau' };
            if (currentUserRole && currentUserRole !== 'Central SSP') {
                const srsForRole = data.srs.find(s => `SRS ${s.name}` === currentUserRole);
                if (srsForRole) {
                    newItem.dranef = srsForRole.dranef;
                    newItem.province = srsForRole.province;
                }
            }
            setCurrentItem(newItem);
        }
        setAvailableStock(null);
        setIsModalOpen(true);
    };

    const handleCloseModal = () => {
        setIsModalOpen(false);
        setCurrentItem(null);
        setSelectedGenus('');
        setAvailableStock(null);
    };

    const handleSave = async () => {
        if (!currentItem || !currentItem.speciesId || !currentItem.calculatedSeedQuantityKg || !currentItem.entrepreneurId || !currentItem.supplyContract) {
            showNotification({ message: "Veuillez remplir tous les champs requis.", type: 'error' });
            return;
        };

        const originalRequest = currentItem.id ? allRequests.find(r => r.id === currentItem.id) : null;
        
        const isNewAndTraite = !currentItem.id && currentItem.status === 'Traité';
        const isExistingAndChangedToTraite = !!currentItem.id && currentItem.status === 'Traité' && originalRequest?.status !== 'Traité';

        if (isNewAndTraite || isExistingAndChangedToTraite) {
            const requiredQty = currentItem.calculatedSeedQuantityKg!;
            const availableStockForSpecies = stockItems
                .filter(item => item.speciesId === currentItem.speciesId && item.quantityKg > 0)
                .sort((a, b) => new Date(a.entryDate).getTime() - new Date(b.entryDate).getTime());
            
            const totalAvailable = availableStockForSpecies.reduce((sum, item) => sum + item.quantityKg, 0);

            if (totalAvailable < requiredQty) {
                showNotification({ message: `Stock insuffisant pour ${speciesMap.get(currentItem.speciesId!)?.commonName}. Requis: ${requiredQty.toFixed(2)} kg, Disponible: ${totalAvailable.toFixed(2)} kg.`, type: 'error' });
                return;
            }

            try {
                let remainingQtyToDeduct = requiredQty;
                const stockUpdates: Promise<any>[] = [];
                const distributionsToCreate: Omit<Distribution, 'id'>[] = [];

                for (const stockItem of availableStockForSpecies) {
                    if (remainingQtyToDeduct <= 0) break;
                    const qtyToDeduct = Math.min(stockItem.quantityKg, remainingQtyToDeduct);
                    
                    stockUpdates.push(updateItem('stockItems', stockItem.id, { quantityKg: stockItem.quantityKg - qtyToDeduct }));

                    const entrepreneur = prestataires.find(p => p.id === currentItem.entrepreneurId);
                    distributionsToCreate.push({
                        stockItemId: stockItem.id,
                        quantityKg: qtyToDeduct,
                        destination: `Entrepreneur: ${entrepreneur?.name || 'Inconnu'} (Contrat: ${currentItem.supplyContract})`,
                        distributionDate: new Date().toISOString().split('T')[0],
                    });
                    remainingQtyToDeduct -= qtyToDeduct;
                }
                
                await Promise.all(stockUpdates);
                if(distributionsToCreate.length > 0) {
                    await addItems('distributions', distributionsToCreate);
                }
                showNotification({ message: 'Stock déduit et distribution enregistrée avec succès.', type: 'success'});
            } catch(e) {
                showNotification({ type: 'error', message: 'Erreur lors de la mise à jour du stock.' });
                return;
            }
        }
        
        try {
            if (currentItem.id) {
                const { id, ...updates } = currentItem as SeedRequest;
                await updateItem('seedRequests', id, updates);
                showNotification({ type: 'success', message: 'Demande mise à jour.'});
            } else {
                const newRequest: Omit<SeedRequest, 'id'> = {
                    ...currentItem,
                    requestDate: currentItem.requestDate || new Date().toISOString().split('T')[0],
                } as Omit<SeedRequest, 'id'>;
                await addItem('seedRequests', newRequest);
                showNotification({ type: 'success', message: 'Demande ajoutée.'});
            }
            await reloadData();
            handleCloseModal();
        } catch (error) {
             console.error("Failed to save seed request", error);
             showNotification({ type: 'error', message: 'Erreur lors de la sauvegarde de la demande.'});
        }
    };


    const handleDelete = async (id: string) => {
        if (window.confirm('Êtes-vous sûr de vouloir supprimer cette demande ?')) {
            try {
                await deleteItem('seedRequests', id);
                showNotification({ type: 'info', message: 'Demande supprimée.' });
                await reloadData();
            } catch (error) {
                console.error("Failed to delete seed request", error);
                showNotification({ type: 'error', message: 'Erreur lors de la suppression de la demande.' });
            }
        }
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        const isNumberInput = (e.target as HTMLInputElement).type === 'number';
        const parsedValue = isNumberInput ? (value === '' ? undefined : parseFloat(value)) : value;

        setCurrentItem(prev => {
            if (!prev) return null;
            const updated = { ...prev, [name]: parsedValue };
            if (name === 'dranef') {
                updated.province = '';
            }
            return updated;
        });
    };

    const handleGenusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        setSelectedGenus(e.target.value);
        setCurrentItem(prev => prev ? { ...prev, speciesId: '' } : null);
    };
    
    const columns: Column<SeedRequest>[] = [
        { Header: 'ID Demande', accessor: 'id' },
        { Header: 'DRANEF', accessor: 'dranef' },
        { Header: 'Espèce', accessor: (row) => speciesMap.get(row.speciesId)?.commonName || 'N/A' },
        { Header: 'Semences (kg)', accessor: (row) => row.calculatedSeedQuantityKg.toFixed(2) },
        { Header: 'Date Demande', accessor: 'requestDate' },
        { 
            Header: 'Statut', 
            accessor: 'status',
            Cell: ({ value }) => {
                const statusColor = {
                    'Nouveau': 'bg-yellow-100 text-yellow-800',
                    'Validé': 'bg-blue-100 text-blue-800',
                    'Traité': 'bg-rose-100 text-rose-800',
                }[value] || 'bg-slate-100 text-slate-800';
                return <span className={`px-2 py-1 text-xs font-medium rounded-full ${statusColor}`}>{value}</span>;
            }
        },
        {
            Header: 'Actions',
            accessor: 'id',
            Cell: ({ row }) => (
                <div className="flex space-x-2">
                    <button onClick={() => handleOpenModal(row)} className="text-blue-600 hover:text-blue-900" title="Modifier">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path d="M17.414 2.586a2 2 0 00-2.828 0L7 10.172V13h2.828l7.586-7.586a2 2 0 000-2.828z" /><path fillRule="evenodd" d="M2 6a2 2 0 012-2h4a1 1 0 010 2H4v10h10v-4a1 1 0 112 0v4a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" clipRule="evenodd" /></svg>
                    </button>
                    <button onClick={() => handleDelete(row.id)} className="text-red-600 hover:text-red-900" title="Supprimer">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
                    </button>
                </div>
            )
        }
    ];

    const provincesForSelectedDranef = currentItem?.dranef ? dranefProvinces[currentItem.dranef] || [] : [];
    const isStationUser = currentUserRole !== 'Central SSP';

    return (
        <div className="space-y-6">
            <h1 className="text-3xl font-bold text-slate-800">Demandes de Semences</h1>
            
            <Card>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4 items-end">
                    <div className="md:col-span-2">
                        <label htmlFor="search" className="sr-only">Rechercher</label>
                        <input
                            id="search"
                            type="text"
                            placeholder="Rechercher par ID, espèce, DRANEF..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                    </div>
                     <div className="grid grid-cols-2 gap-2">
                        <div>
                             <label htmlFor="startDate" className="block text-sm font-medium text-slate-700">De</label>
                             <input
                                id="startDate"
                                type="date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-rose-500"
                            />
                        </div>
                        <div>
                            <label htmlFor="endDate" className="block text-sm font-medium text-slate-700">À</label>
                            <input
                                id="endDate"
                                type="date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-rose-500"
                            />
                        </div>
                    </div>
                    {isStationUser && (
                        <button 
                            onClick={() => handleOpenModal()}
                            className="px-4 py-2 bg-rose-600 text-white rounded-md hover:bg-rose-700 transition-colors shadow focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2">
                            Ajouter une Demande
                        </button>
                    )}
                </div>
                <Table columns={columns} data={filteredRequests} />
            </Card>

             {isModalOpen && currentItem && (
                <Modal isOpen={isModalOpen} onClose={handleCloseModal} title={currentItem.id ? 'Modifier la Demande' : 'Nouvelle Demande'}>
                     <div className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label htmlFor="dranef" className="block text-sm font-medium text-slate-700">DRANEF</label>
                                <select name="dranef" value={currentItem.dranef || ''} onChange={handleInputChange} disabled={isStationUser} className="mt-1 block w-full pl-3 pr-10 py-2 border-slate-300 focus:outline-none focus:ring-rose-500 focus:border-rose-500 sm:text-sm rounded-md disabled:bg-slate-100 disabled:cursor-not-allowed">
                                    <option value="">Sélectionner une DRANEF</option>
                                    {DRANEFS.map(d => <option key={d} value={d}>{d}</option>)}
                                </select>
                            </div>
                             <div>
                                <label htmlFor="province" className="block text-sm font-medium text-slate-700">Province (DPANEF)</label>
                                <select 
                                    name="province" 
                                    value={currentItem.province || ''} 
                                    onChange={handleInputChange}
                                    disabled={isStationUser || !currentItem.dranef}
                                    className="mt-1 block w-full pl-3 pr-10 py-2 border-slate-300 focus:outline-none focus:ring-rose-500 focus:border-rose-500 sm:text-sm rounded-md disabled:bg-slate-100 disabled:cursor-not-allowed"
                                >
                                    <option value="">Sélectionner une province</option>
                                    {provincesForSelectedDranef.map(p => <option key={p} value={p}>{p}</option>)}
                                </select>
                            </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                             <div>
                                <label htmlFor="supplyContract" className="block text-sm font-medium text-slate-700">Marché de fourniture</label>
                                <input type="text" name="supplyContract" value={currentItem.supplyContract || ''} onChange={handleInputChange} className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm"/>
                            </div>
                        </div>
                        <div>
                            <label htmlFor="entrepreneurId" className="block text-sm font-medium text-slate-700">Entrepreneur</label>
                            <select name="entrepreneurId" value={currentItem.entrepreneurId || ''} onChange={handleInputChange} className="mt-1 block w-full pl-3 pr-10 py-2 border-slate-300 focus:outline-none focus:ring-rose-500 focus:border-rose-500 sm:text-sm rounded-md">
                                <option value="">Sélectionner un entrepreneur</option>
                                {prestataires.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                            </select>
                        </div>
                         <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700">Genre</label>
                                <select value={selectedGenus} onChange={handleGenusChange} className="mt-1 block w-full pl-3 pr-10 py-2 border-slate-300 focus:outline-none focus:ring-rose-500 focus:border-rose-500 sm:text-sm rounded-md">
                                    <option value="">Sélectionner un genre</option>
                                    {genera.map(g => <option key={g} value={g}>{g}</option>)}
                                </select>
                            </div>
                            <div>
                                <label htmlFor="speciesId" className="block text-sm font-medium text-slate-700">Espèce</label>
                                <select name="speciesId" value={currentItem.speciesId || ''} onChange={handleInputChange} disabled={!selectedGenus} className="mt-1 block w-full pl-3 pr-10 py-2 border-slate-300 focus:outline-none focus:ring-rose-500 focus:border-rose-500 sm:text-sm rounded-md disabled:bg-slate-50">
                                    <option value="">Sélectionner une espèce</option>
                                    {selectedGenus && speciesByGenus.get(selectedGenus)?.map(s => <option key={s.id} value={s.id}>{s.commonName}</option>)}
                                </select>
                            </div>
                         </div>

                        {availableStock !== null && (
                            <div className="mt-4 p-3 bg-slate-100 rounded-md">
                                <p className="text-sm font-medium text-slate-700">
                                    Stock disponible dans cette station : 
                                    <span className="font-bold text-lg text-rose-600 ml-2">{availableStock.toFixed(2)} kg</span>
                                </p>
                                {currentItem?.calculatedSeedQuantityKg && availableStock < currentItem.calculatedSeedQuantityKg && (
                                    <p className="text-sm font-semibold text-red-600 mt-1">
                                        Attention: La quantité demandée dépasse le stock disponible.
                                    </p>
                                )}
                            </div>
                        )}
                         
                         <div>
                            <label htmlFor="calculatedSeedQuantityKg" className="block text-sm font-medium text-slate-700">Quantité de semences demandée (kg)</label>
                            <input type="number" name="calculatedSeedQuantityKg" value={currentItem.calculatedSeedQuantityKg || ''} onChange={handleInputChange} className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm"/>
                        </div>
                        <div>
                            <label htmlFor="requestDate" className="block text-sm font-medium text-slate-700">Date de Demande</label>
                            <input type="date" name="requestDate" value={currentItem.requestDate || ''} onChange={handleInputChange} className="mt-1 block w-full px-3 py-2 border border-slate-300 rounded-md shadow-sm"/>
                        </div>
                         <div>
                            <label htmlFor="status" className="block text-sm font-medium text-slate-700">Statut</label>
                            <select name="status" value={currentItem.status} onChange={handleInputChange} className="mt-1 block w-full pl-3 pr-10 py-2 border-slate-300 focus:outline-none focus:ring-rose-500 focus:border-rose-500 sm:text-sm rounded-md">
                               <option>Nouveau</option>
                               <option>Validé</option>
                               <option>Traité</option>
                            </select>
                        </div>
                        <div className="flex justify-end space-x-3 pt-4">
                            <button onClick={handleCloseModal} className="px-4 py-2 bg-slate-200 text-slate-800 rounded-md hover:bg-slate-300">Annuler</button>
                            <button onClick={handleSave} className="px-4 py-2 bg-rose-600 text-white rounded-md hover:bg-rose-700">Sauvegarder</button>
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
};

export default SeedRequests;