

import React, { useState, useMemo } from 'react';
import type { MockData, QualityCheck, Lot, Species, Role, Provenance, Region, SeedStand, NotificationType } from '../types';
import Card from './shared/Card';
import Table from './shared/Table';
import type { Column } from './shared/Table';
import Modal from './shared/Modal';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
// FIX: Import apiService functions and supabase client for data mutations.
import { addItem, updateItem, deleteItem, supabase } from '../services/apiService';


interface QualityControlProps {
    data: MockData;
    // FIX: Changed setData to reloadData to refetch data from the server after mutations.
    reloadData: () => Promise<void>;
    currentUserRole: Role;
    // FIX: Added showNotification for user feedback.
    showNotification: (notification: NotificationType) => void;
}

const srsIdMap: { [key: string]: string } = {
    'SRS Azrou': 'srs-01',
    'SRS Sidi Amira': 'srs-02',
    'SRS Chefchaouen': 'srs-03',
    'SRS Marrakech': 'srs-04',
};

type TestRow = {
  // a temporary id for react keys
  tempId: string;
  testType: keyof Omit<QualityCheck, 'id' | 'lotId' | 'date'> | '';
  value?: number;
  date: string;
};

const testTypeOptions: { value: keyof Omit<QualityCheck, 'id' | 'lotId' | 'date'>, label: string }[] = [
    { value: 'germinationRate', label: 'Taux Germination (%)' },
    { value: 'purity', label: 'Pureté (%)' },
    { value: 'moistureContent', label: 'Teneur en Eau (%)' },
    { value: 'thousandSeedWeight', label: 'Poids/1000 Grains (g)' },
];


const QualityControl: React.FC<QualityControlProps> = ({ data, reloadData, currentUserRole, showNotification }) => {
    const { qualityChecks: allQualityChecks, lots, species, provenances, seedStands, regions } = data;
    
    const [filterLotId, setFilterLotId] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalState, setModalState] = useState<{
        lotId: string;
        tests: TestRow[];
        originalCheckId?: string;
    } | null>(null);

    const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
    const [historyLotData, setHistoryLotData] = useState<{lotId: string; checks: QualityCheck[] } | null>(null);
    
    const { speciesMap, lotMap, provenanceMap, seedStandMap, regionMap } = useMemo(() => {
        const speciesMap = new Map(species.map(s => [s.id, s]));
        const lotMap = new Map(lots.map(l => [l.id, l]));
        const provenanceMap = new Map(provenances.map(p => [p.id, p]));
        const seedStandMap = new Map(seedStands.map(ss => [ss.id, ss]));
        const regionMap = new Map(regions.map(r => [r.id, r]));
        return { speciesMap, lotMap, provenanceMap, seedStandMap, regionMap };
    }, [species, lots, provenances, seedStands, regions]);

    const lotsBySpecies = useMemo(() => {
        const sortedLots = [...lots].sort((a, b) => a.id.localeCompare(b.id));
        const grouped = new Map<string, Lot[]>();
        sortedLots.forEach(lot => {
            const species = speciesMap.get(lot.speciesId);
            const groupName = species ? species.commonName : 'Espèce Inconnue';
            if (!grouped.has(groupName)) {
                grouped.set(groupName, []);
            }
            grouped.get(groupName)!.push(lot);
        });
        return new Map([...grouped.entries()].sort((a, b) => a[0].localeCompare(b[0])));
    }, [lots, speciesMap]);

    const visibleChecks = useMemo(() => {
        if (currentUserRole === 'Central SSP') {
            return allQualityChecks;
        }
        const srsId = srsIdMap[currentUserRole!];
        if (!srsId) return [];
        const relevantLotIds = new Set(lots.filter(lot => lot.srsId === srsId).map(lot => lot.id));
        return allQualityChecks.filter(check => relevantLotIds.has(check.lotId));
    }, [allQualityChecks, lots, currentUserRole]);

    const filteredChecks = useMemo(() => {
        return visibleChecks.filter(check => {
            const matchesLot = !filterLotId || check.lotId === filterLotId;
            
            const checkDate = new Date(check.date);
            const start = startDate ? new Date(startDate) : null;
            const end = endDate ? new Date(endDate) : null;
            if(start) start.setHours(0,0,0,0);
            if(end) end.setHours(23, 59, 59, 999);

            const matchesDate = (!start || checkDate >= start) && (!end || checkDate <= end);

            return matchesLot && matchesDate;
        }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [visibleChecks, filterLotId, startDate, endDate]);

    const handleOpenModal = (check: QualityCheck | null = null) => {
        if (check) {
            const tests: TestRow[] = [];
            testTypeOptions.forEach(({ value }) => {
                if (check[value] !== undefined && check[value] !== null) {
                    tests.push({
                        tempId: `${check.id}-${value}`,
                        testType: value,
                        value: check[value],
                        date: check.date,
                    });
                }
            });
            setModalState({ lotId: check.lotId, tests, originalCheckId: check.id });
        } else {
            setModalState({
                lotId: '',
                tests: [{ tempId: Date.now().toString(), testType: '', date: new Date().toISOString().split('T')[0] }],
                originalCheckId: undefined,
            });
        }
        setIsModalOpen(true);
    };


    const handleCloseModal = () => {
        setIsModalOpen(false);
        setModalState(null);
    };
    
    const handleViewHistory = (lotId: string) => {
        const checksForLot = allQualityChecks
            .filter(qc => qc.lotId === lotId)
            .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
        
        setHistoryLotData({
            lotId: lotId,
            checks: checksForLot
        });
        setIsHistoryModalOpen(true);
    };

    const handleSave = async () => {
        if (!modalState) return;
        const { lotId, tests, originalCheckId } = modalState;
    
        if (!lotId) {
            alert("Veuillez sélectionner un lot.");
            return;
        }
    
        const testsByDate = new Map<string, Partial<Omit<QualityCheck, 'id' | 'lotId' | 'date'>>>();
        for (const test of tests) {
            if (!test.testType || test.value === undefined || test.value === null || String(test.value).trim() === '') continue;
            if (!testsByDate.has(test.date)) {
                testsByDate.set(test.date, {});
            }
            testsByDate.get(test.date)![test.testType] = Number(test.value);
        }
    
        if (testsByDate.size === 0) {
            alert("Veuillez saisir au moins un résultat de test valide.");
            return;
        }
    
        try {
            if (originalCheckId) {
                await deleteItem('qualityChecks', originalCheckId);
            }
        
            for (const [date, testValues] of testsByDate.entries()) {
                const { data: existing } = await supabase.from('quality_checks').select('id').eq('lotId', lotId).eq('date', date).maybeSingle();
                
                if (existing) {
                    await updateItem('qualityChecks', existing.id, testValues);
                } else {
                    await addItem('qualityChecks', { lotId, date, ...testValues });
                }
            }
            
            showNotification({ type: 'success', message: 'Contrôles de qualité enregistrés.' });
            await reloadData();
            handleCloseModal();
        } catch (error) {
            console.error("Failed to save quality checks", error);
            showNotification({ type: 'error', message: "Erreur lors de la sauvegarde des contrôles." });
        }
    };


    const handleDelete = async (id: string) => {
        if (window.confirm('Êtes-vous sûr de vouloir supprimer cette entrée de contrôle ?')) {
            try {
                await deleteItem('qualityChecks', id);
                showNotification({ type: 'info', message: 'Contrôle supprimé.' });
                await reloadData();
            } catch (error) {
                console.error("Failed to delete quality check", error);
                showNotification({ type: 'error', message: 'Erreur lors de la suppression.' });
            }
        }
    };

    const getLotTooltipText = (lotId: string): string => {
        const lot = lotMap.get(lotId);
        if (!lot) return lotId;

        const speciesName = speciesMap.get(lot.speciesId)?.commonName || 'Inconnue';
        let sourceText = '';
        if (lot.provenanceId) {
            const provenance = provenanceMap.get(lot.provenanceId);
            sourceText = `Provenance: ${provenance?.name || 'Inconnue'}`;
        } else if (lot.seedStandId) {
            const seedStand = seedStandMap.get(lot.seedStandId);
            const region = seedStand ? regionMap.get(seedStand.regionId) : null;
            sourceText = `Peuplement: ${seedStand?.name || 'Inconnu'} (${region?.name || 'Région Inconnue'})`;
        }
        
        return `Lot: ${lot.id}\nAnnée: ${lot.harvestYear}\nEspèce: ${speciesName}\n${sourceText}`;
    };

    const columns: Column<QualityCheck>[] = [
        { 
            Header: 'ID Lot', 
            accessor: 'lotId',
            Cell: ({ value }) => <span title={getLotTooltipText(value)} className="font-semibold text-slate-800">{value}</span>
        },
        { Header: 'Espèce', accessor: (row) => {
            const lot = lotMap.get(row.lotId);
            return lot ? speciesMap.get(lot.speciesId)?.commonName : 'N/A';
        }},
        { Header: 'Date', accessor: 'date' },
        { Header: 'Taux Germ. (%)', accessor: 'germinationRate', Cell: ({ value }) => value ?? 'N/A' },
        { Header: 'Pureté (%)', accessor: 'purity', Cell: ({ value }) => value ?? 'N/A' },
        { Header: 'Teneur Eau (%)', accessor: 'moistureContent', Cell: ({ value }) => value ?? 'N/A' },
        { Header: 'Poids/1000 Grains (g)', accessor: 'thousandSeedWeight', Cell: ({ value }) => value ?? 'N/A' },
        {
            Header: 'Actions',
            accessor: 'id',
            Cell: ({ row }) => (
                <div className="flex space-x-2">
                    <button onClick={() => handleViewHistory(row.lotId)} className="text-gray-500 hover:text-gray-800" title="Historique du lot">
                        <HistoryIcon />
                    </button>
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

    const handleModalLotChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        setModalState(prev => prev ? { ...prev, lotId: e.target.value } : null);
    };

    const handleTestChange = (tempId: string, field: keyof TestRow, value: any) => {
        setModalState(prev => {
            if (!prev) return null;
            return {
                ...prev,
                tests: prev.tests.map(t => t.tempId === tempId ? { ...t, [field]: value } : t)
            };
        });
    };

    const addTestRow = () => {
        setModalState(prev => {
            if (!prev) return null;
            const lastDate = prev.tests.length > 0 ? prev.tests[prev.tests.length - 1].date : new Date().toISOString().split('T')[0];
            return {
                ...prev,
                tests: [...prev.tests, { tempId: Date.now().toString(), testType: '', date: lastDate }]
            };
        });
    };

    const removeTestRow = (tempId: string) => {
        setModalState(prev => {
            if (!prev) return null;
            const newTests = prev.tests.filter(t => t.tempId !== tempId);
            if (newTests.length === 0) {
                 return { ...prev, tests: [{ tempId: Date.now().toString(), testType: '', date: new Date().toISOString().split('T')[0] }] };
            }
            return { ...prev, tests: newTests };
        });
    };

    return (
        <div className="space-y-6">
            <h1 className="text-3xl font-bold text-slate-800">Contrôle Qualité</h1>
            <Card>
                 <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-4 items-end">
                    <div>
                        <label htmlFor="lotFilter" className="block text-sm font-medium text-slate-700">Filtrer par Lot</label>
                        <select id="lotFilter" value={filterLotId} onChange={e => setFilterLotId(e.target.value)} className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-rose-500">
                           <option value="">Tous les lots</option>
                           {[...new Set(visibleChecks.map(qc => qc.lotId))].sort().map(lotId => <option key={lotId} value={lotId}>{lotId}</option>)}
                        </select>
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
                    <button 
                        onClick={() => handleOpenModal()}
                        className="px-4 py-2 bg-rose-600 text-white rounded-md hover:bg-rose-700 transition-colors shadow focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2">
                        Nouveau Contrôle
                    </button>
                </div>
                <Table columns={columns} data={filteredChecks} />
            </Card>

            {isModalOpen && modalState && (
                <Modal isOpen={isModalOpen} onClose={handleCloseModal} title={modalState.originalCheckId ? 'Modifier le Contrôle' : 'Nouveau Contrôle'}>
                    <div className="space-y-4">
                        <div>
                            <label htmlFor="lotId" className="block text-sm font-medium text-slate-700">Lot*</label>
                             <select name="lotId" value={modalState.lotId} onChange={handleModalLotChange} className="mt-1 block w-full input-field">
                                <option value="">Sélectionner un lot</option>
                                {Array.from(lotsBySpecies.entries()).map(([speciesName, speciesLots]) => (
                                    <optgroup key={speciesName} label={speciesName}>
                                        {speciesLots.map(l => (
                                            <option key={l.id} value={l.id}>{l.id}</option>
                                        ))}
                                    </optgroup>
                                ))}
                            </select>
                        </div>
                        
                        <div className="space-y-3 pt-2">
                           <h3 className="text-md font-medium text-slate-800 border-b pb-2">Tests</h3>
                           {modalState.tests.map((test, index) => (
                               <div key={test.tempId} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-center p-3 bg-slate-50 rounded-lg">
                                    <div className="md:col-span-2 grid grid-cols-2 gap-2">
                                        <div>
                                            <label className="block text-xs font-medium text-slate-600">Type de test</label>
                                            <select 
                                                value={test.testType} 
                                                onChange={(e) => handleTestChange(test.tempId, 'testType', e.target.value)}
                                                className="mt-1 w-full input-field-sm"
                                            >
                                                <option value="">Sélectionner...</option>
                                                {testTypeOptions.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-medium text-slate-600">Valeur</label>
                                            <input 
                                                type="number" 
                                                value={test.value ?? ''}
                                                onChange={(e) => handleTestChange(test.tempId, 'value', e.target.valueAsNumber)}
                                                className="mt-1 w-full input-field-sm"
                                            />
                                        </div>
                                    </div>
                                   <div>
                                       <label className="block text-xs font-medium text-slate-600">Date du test</label>
                                       <input 
                                            type="date" 
                                            value={test.date}
                                            onChange={(e) => handleTestChange(test.tempId, 'date', e.target.value)}
                                            className="mt-1 w-full input-field-sm"
                                        />
                                   </div>
                                   <div className="flex items-end h-full">
                                        <button 
                                            onClick={() => removeTestRow(test.tempId)}
                                            className="p-2 text-red-500 hover:bg-red-100 rounded-md"
                                            title="Supprimer ce test"
                                        >
                                           <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                                <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                                            </svg>
                                        </button>
                                   </div>
                               </div>
                           ))}
                           <button onClick={addTestRow} className="px-3 py-1.5 text-sm bg-rose-100 text-rose-800 rounded-md hover:bg-rose-200">+ Ajouter un test</button>
                        </div>

                        <div className="flex justify-end space-x-3 pt-4">
                            <button onClick={handleCloseModal} className="px-4 py-2 bg-slate-200 text-slate-800 rounded-md hover:bg-slate-300">Annuler</button>
                            <button onClick={handleSave} className="px-4 py-2 bg-rose-600 text-white rounded-md hover:bg-rose-700">Sauvegarder</button>
                        </div>
                    </div>
                </Modal>
            )}

            {isHistoryModalOpen && historyLotData && (
                 <Modal isOpen={isHistoryModalOpen} onClose={() => setIsHistoryModalOpen(false)} title={`Fiche d'Identité du Lot: ${historyLotData.lotId}`}>
                    <div className="space-y-6">
                        <div className="p-4 bg-slate-50 rounded-lg">
                            <h3 className="text-lg font-semibold text-slate-800">Informations du Lot</h3>
                            <p className="text-slate-600"><strong>Espèce:</strong> { lotMap.get(historyLotData.lotId) ? speciesMap.get(lotMap.get(historyLotData.lotId)!.speciesId)?.commonName : 'N/A' }</p>
                        </div>
                        
                        <div>
                             <h3 className="text-lg font-semibold text-slate-800 mb-2">Évolution des Indicateurs Qualité</h3>
                             <div className="w-full h-80 pr-4">
                                <ResponsiveContainer width="100%" height="100%">
                                    <LineChart data={historyLotData.checks} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                                        <CartesianGrid strokeDasharray="3 3" />
                                        <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                                        <YAxis label={{ value: 'Valeur (%)', angle: -90, position: 'insideLeft' }} />
                                        <Tooltip />
                                        <Legend />
                                        <Line type="monotone" connectNulls dataKey="germinationRate" name="Taux Germination" stroke="#e11d48" strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }}/>
                                        <Line type="monotone" connectNulls dataKey="purity" name="Pureté" stroke="#3b82f6" strokeWidth={2} />
                                        <Line type="monotone" connectNulls dataKey="moistureContent" name="Teneur en Eau" stroke="#f59e0b" strokeWidth={2} />
                                    </LineChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        <div>
                            <h3 className="text-lg font-semibold text-slate-800 mb-2">Historique des Contrôles</h3>
                             <div className="max-h-64 overflow-y-auto">
                                <table className="min-w-full divide-y divide-slate-200">
                                    <thead className="bg-slate-50 sticky top-0">
                                        <tr>
                                            <th className="px-4 py-2 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Date</th>
                                            <th className="px-4 py-2 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Germ. (%)</th>
                                            <th className="px-4 py-2 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Pureté (%)</th>
                                            <th className="px-4 py-2 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Humid. (%)</th>
                                            <th className="px-4 py-2 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">Poids/1000g</th>
                                        </tr>
                                    </thead>
                                    <tbody className="bg-white divide-y divide-slate-200">
                                        {historyLotData.checks.map(check => (
                                            <tr key={check.id}>
                                                <td className="px-4 py-2 whitespace-nowrap text-sm text-slate-600">{check.date}</td>
                                                <td className="px-4 py-2 whitespace-nowrap text-sm text-slate-600">{check.germinationRate ?? 'N/A'}</td>
                                                <td className="px-4 py-2 whitespace-nowrap text-sm text-slate-600">{check.purity ?? 'N/A'}</td>
                                                <td className="px-4 py-2 whitespace-nowrap text-sm text-slate-600">{check.moistureContent ?? 'N/A'}</td>
                                                <td className="px-4 py-2 whitespace-nowrap text-sm text-slate-600">{check.thousandSeedWeight ?? 'N/A'}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                 </Modal>
            )}
        </div>
    );
};

const HistoryIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clipRule="evenodd" />
    </svg>
);


export default QualityControl;