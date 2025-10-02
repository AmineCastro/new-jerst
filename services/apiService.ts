import { createClient, SupabaseClient } from '@supabase/supabase-js'
import type { MockData, TreeEvaluation } from '../types';

// ====================================================================
// ✅ CONFIGURATION SUPABASE
// ====================================================================
const SUPABASE_URL = "https://phqfvmxuubifcqnzvssi.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBocWZ2bXh1dWJpZmNxbnp2c3NpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTkzODA5NjUsImV4cCI6MjA3NDk1Njk2NX0.0kZg7I9C4f7vn2tJ5UkFWmTHqhQ2UYqJ0GnUUFqbiW8";
// ====================================================================

let supabaseInstance: SupabaseClient;

// Nous vérifions si les clés sont des placeholders. Si c'est le cas, nous créons un client factice pour éviter de faire planter l'application.
// L'application échouera alors de manière contrôlée lors de la tentative de récupération des données.
if (!SUPABASE_URL || !SUPABASE_KEY || SUPABASE_URL.includes('URL_ICI')) {
    console.error("Veuillez configurer vos clés Supabase dans le fichier services/apiService.ts.");
    supabaseInstance = createClient('http://localhost:54321', 'invalid-key');
} else {
    supabaseInstance = createClient(SUPABASE_URL, SUPABASE_KEY);
}

export const supabase = supabaseInstance;


const tableMap = {
    species: 'species',
    regions: 'regions',
    provenances: 'provenances',
    srs: 'srs',
    seedStands: 'seed_stands',
    lots: 'lots',
    seedTreatments: 'seed_treatments',
    qualityChecks: 'quality_checks',
    stockItems: 'stock_items',
    fructificationEvaluations: 'fructification_evaluations',
    treeEvaluations: 'tree_evaluations', 
    seedRequests: 'seed_requests',
    evaluationPrograms: 'evaluation_programs',
    prestataires: 'prestataires',
    distributions: 'distributions',
    purchaseRecords: 'purchase_records',
    receptions: 'receptions',
    stationSeedNeeds: 'station_seed_needs',
    gisLayers: 'gis_layers',
};

type TableName = keyof typeof tableMap;

export const fetchAllData = async (): Promise<MockData> => {
    const tablesToFetch = Object.keys(tableMap).filter(k => k !== 'treeEvaluations');

    const fetchPromises = tablesToFetch.map(async (key) => {
        const tableName = tableMap[key as TableName];
        const { data, error } = await supabase.from(tableName).select('*');
        if (error) {
            console.error(`Error fetching ${tableName}:`, error);
            throw error;
        }
        return { [key]: data };
    });

    const results = await Promise.all(fetchPromises);
    // FIX: Cast to unknown first to satisfy TypeScript's strict type checking.
    const combinedData = results.reduce((acc, current) => ({ ...acc, ...current }), {}) as unknown as MockData;

    // Special handling for nested tree evaluations
    if (combinedData.fructificationEvaluations && combinedData.fructificationEvaluations.length > 0) {
        const fructEvalIds = combinedData.fructificationEvaluations.map(fe => fe.id);
        const { data: allTreeEvals, error } = await supabase
            .from('tree_evaluations')
            .select('*')
            .in('fructificationEvaluationId', fructEvalIds);

        if (error) {
            console.error(`Error fetching all tree_evaluations:`, error);
            combinedData.fructificationEvaluations.forEach(fe => fe.treeEvaluations = []);
        } else {
            combinedData.fructificationEvaluations.forEach(fe => {
                fe.treeEvaluations = allTreeEvals.filter((te: TreeEvaluation & {fructificationEvaluationId: string}) => te.fructificationEvaluationId === fe.id);
            });
        }
    } else if (combinedData.fructificationEvaluations) {
        combinedData.fructificationEvaluations.forEach(fe => fe.treeEvaluations = []);
    }
    
    return combinedData as unknown as MockData;
};

// Generic mutation functions
export const addItem = async (tableName: TableName, item: any) => {
    const { data, error } = await supabase.from(tableMap[tableName]).insert(item).select().single();
    if (error) throw error;
    return data;
};

export const addItems = async (tableName: TableName, items: any[]) => {
    const { data, error } = await supabase.from(tableMap[tableName]).insert(items).select();
    if (error) throw error;
    return data;
};

export const updateItem = async (tableName: TableName, id: string, updates: any) => {
    const { data, error } = await supabase.from(tableMap[tableName]).update(updates).eq('id', id).select().single();
    if (error) throw error;
    return data;
};

export const deleteItem = async (tableName: TableName, id: string) => {
    const { error } = await supabase.from(tableMap[tableName]).delete().eq('id', id);
    if (error) throw error;
};

export const deleteItems = async (tableName: TableName, ids: string[]) => {
    const { error } = await supabase.from(tableMap[tableName]).delete().in('id', ids);
    if (error) throw error;
}


// Mock AI Insights function, kept to avoid breaking the Dashboard
export const getAIInsights = async (summary: any): Promise<string> => {
    console.log("Simulating AI insights call with summary:", summary);
    
    return new Promise(resolve => {
        setTimeout(() => {
            const insights = [
                `**Alert Stock** : Le stock total de ${summary.totalStockKg.toFixed(2)} kg est critique. Prioriser les nouvelles récoltes et achats pour les espèces en déficit.`,
                `**Contrôle Qualité** : Avec ${summary.pendingQc} lots non-conformes, une révision des protocoles de contrôle ou des fournisseurs est nécessaire pour améliorer la qualité.`,
                `**Déficit Majeur** : Le déficit pour ${summary.deficits[0]?.speciesName || 'certaines espèces'} est important. Lancer un programme d'évaluation de fructification pour cette espèce.`
            ];
            resolve(insights.join('\n\n'));
        }, 1500); 
    });
};
