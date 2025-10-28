import React, { useState, useMemo, useEffect } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Label } from 'recharts';
import { ChartBarIcon, HeartEcgIcon, HeartPulseIcon, UserPlusIcon, UsersIcon, ArrowLeftIcon, TrashIcon } from './components/Icons';

// --- TYPE DEFINITIONS ---
type RehabPhase = 'II' | 'III';
type View = 'dashboard' | 'calculator';

interface Zone {
  name: string;
  intensity: string;
  targetHrRange: string;
  color: string;
}

interface Patient {
  id: string;
  name: string;
  age: number;
  restingHr: number;
  rehabPhase: RehabPhase;
  zones: Zone[];
}

// --- CONSTANTS ---
const REHAB_PHASES: Record<RehabPhase, { name: string; zones: { name: string; intensity: [number, number]; color: string; }[] }> = {
  'II': {
    name: 'Fase II (Supervisada)',
    zones: [
      { name: 'Calentamiento / Recuperación', intensity: [40, 50], color: '#60A5FA' },
      { name: 'Condicionamiento Aeróbico', intensity: [50, 60], color: '#34D399' },
      { name: 'Desarrollo Aeróbico', intensity: [60, 70], color: '#FBBF24' },
    ],
  },
  'III': {
    name: 'Fase III (Mantenimiento)',
    zones: [
      { name: 'Aeróbico Ligero', intensity: [50, 60], color: '#34D399' },
      { name: 'Aeróbico Moderado', intensity: [60, 75], color: '#FBBF24' },
      { name: 'Aeróbico Vigoroso', intensity: [75, 85], color: '#F87171' },
    ],
  },
};

// --- CUSTOM HOOK ---
function useLocalStorage<T>(key: string, initialValue: T): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [storedValue, setStoredValue] = useState<T>(() => {
    try {
      const item = window.localStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch (error) {
      console.error(error);
      return initialValue;
    }
  });

  const setValue: React.Dispatch<React.SetStateAction<T>> = (value) => {
    try {
      const valueToStore = value instanceof Function ? value(storedValue) : value;
      setStoredValue(valueToStore);
      window.localStorage.setItem(key, JSON.stringify(valueToStore));
    } catch (error) {
      console.error(error);
    }
  };

  return [storedValue, setValue];
}


// --- REUSABLE COMPONENTS ---
const Header: React.FC<{ title: string; showBackButton?: boolean; onBack?: () => void }> = ({ title, showBackButton, onBack }) => (
  <header className="relative flex items-center justify-center p-4 bg-white border-b border-gray-200">
    {showBackButton && (
      <button onClick={onBack} className="absolute left-4 p-2 rounded-full hover:bg-gray-100" aria-label="Volver">
        <ArrowLeftIcon className="w-6 h-6 text-gray-600" />
      </button>
    )}
    <div className="flex items-center space-x-3">
      <HeartEcgIcon className="w-8 h-8 text-blue-600" />
      <h1 className="text-xl font-bold text-gray-800">{title}</h1>
    </div>
  </header>
);

const PatientCalculator: React.FC<{
  patientToEdit: Patient | null;
  onSave: (patient: Omit<Patient, 'id' | 'zones'> & { id?: string; zones: Zone[] }) => void;
  onDelete: (id: string) => void;
  onBack: () => void;
}> = ({ patientToEdit, onSave, onDelete, onBack }) => {
  const [name, setName] = useState(patientToEdit?.name || '');
  const [age, setAge] = useState(patientToEdit?.age.toString() || '');
  const [restingHr, setRestingHr] = useState(patientToEdit?.restingHr.toString() || '');
  const [rehabPhase, setRehabPhase] = useState<RehabPhase>(patientToEdit?.rehabPhase || 'II');
  const [zones, setZones] = useState<Zone[] | null>(patientToEdit?.zones || null);

  // --- AUTO-SAVE AND RESTORE LOGIC ---

  // Restore draft on component load
  useEffect(() => {
    const draftKey = patientToEdit ? `rehaCardioDraft_${patientToEdit.id}` : 'rehaCardioDraft_new';
    const savedDraftJSON = localStorage.getItem(draftKey);

    if (savedDraftJSON) {
        const savedDraft = JSON.parse(savedDraftJSON);
        
        const isDraftDifferent = patientToEdit 
            ? savedDraft.name !== patientToEdit.name ||
              String(savedDraft.age) !== String(patientToEdit.age) ||
              String(savedDraft.restingHr) !== String(patientToEdit.restingHr) ||
              savedDraft.rehabPhase !== patientToEdit.rehabPhase
            : true; // Any draft for a new patient is different.

        if (isDraftDifferent) {
            if (window.confirm("Hemos encontrado cambios sin guardar. ¿Desea restaurarlos?")) {
                setName(savedDraft.name || '');
                setAge(savedDraft.age || '');
                setRestingHr(savedDraft.restingHr || '');
                setRehabPhase(savedDraft.rehabPhase || 'II');
            } else {
                // User explicitly chose not to restore, so clear the draft.
                localStorage.removeItem(draftKey);
            }
        } else {
            // Draft is the same as the current patient data, so it's stale. Silently remove it.
            localStorage.removeItem(draftKey);
        }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patientToEdit]);

  // Auto-save form data periodically
  useEffect(() => {
    const draftKey = patientToEdit ? `rehaCardioDraft_${patientToEdit.id}` : 'rehaCardioDraft_new';

    // Don't auto-save an empty form for a new patient.
    if (!patientToEdit && !name && !age && !restingHr) {
      return;
    }

    const intervalId = setInterval(() => {
      const draft = { name, age, restingHr, rehabPhase };
      localStorage.setItem(draftKey, JSON.stringify(draft));
    }, 30000); // 30 seconds

    return () => {
      clearInterval(intervalId);
    };
  }, [name, age, restingHr, rehabPhase, patientToEdit]);

  const clearDraft = () => {
    const draftKey = patientToEdit ? `rehaCardioDraft_${patientToEdit.id}` : 'rehaCardioDraft_new';
    localStorage.removeItem(draftKey);
  };

  // --- END AUTO-SAVE LOGIC ---


  const handleCalculate = () => {
    const ageNum = parseInt(age, 10);
    const restingHrNum = parseInt(restingHr, 10);

    if (isNaN(ageNum) || isNaN(restingHrNum) || ageNum <= 0 || restingHrNum <= 0) {
      alert("Por favor, ingrese valores válidos para edad y Frecuencia Cardíaca en reposo.");
      return;
    }

    const maxHr = 220 - ageNum;
    const hrr = maxHr - restingHrNum;
    const phaseZones = REHAB_PHASES[rehabPhase].zones;

    const calculatedZones = phaseZones.map(zoneInfo => {
      const [low, high] = zoneInfo.intensity;
      const targetHrLow = Math.round((hrr * (low / 100)) + restingHrNum);
      const targetHrHigh = Math.round((hrr * (high / 100)) + restingHrNum);
      return {
        name: zoneInfo.name,
        intensity: `${low}-${high}%`,
        targetHrRange: `${targetHrLow} - ${targetHrHigh} lpm`,
        color: zoneInfo.color,
      };
    });
    setZones(calculatedZones);
  };

  const handleSave = () => {
    if (!name || !age || !restingHr || !zones) {
      alert('Por favor, complete todos los campos y calcule las zonas antes de guardar.');
      return;
    }
    clearDraft();
    onSave({
      id: patientToEdit?.id,
      name,
      age: parseInt(age, 10),
      restingHr: parseInt(restingHr, 10),
      rehabPhase,
      zones,
    });
  };

  const handleDelete = () => {
    if (patientToEdit && window.confirm(`¿Está seguro que desea eliminar a ${patientToEdit.name}?`)) {
      clearDraft();
      onDelete(patientToEdit.id);
    }
  }

  const chartData = useMemo(() => {
    if (!zones) return [];
    return REHAB_PHASES[rehabPhase].zones.map(zoneInfo => ({
      name: zoneInfo.name,
      value: zoneInfo.intensity[1] - zoneInfo.intensity[0],
      color: zoneInfo.color
    }));
  }, [zones, rehabPhase]);

  const totalTargetHrRange = useMemo(() => {
    if (!zones || zones.length === 0) return 'FC';
    const firstRange = zones[0].targetHrRange.split(' ')[0];
    const lastRange = zones[zones.length - 1].targetHrRange.split(' ')[2];
    return `${firstRange}-${lastRange}`;
  }, [zones]);
  
  const isFormInvalid = !name || !age || !restingHr;

  return (
    <div className="p-4 space-y-4">
      <h2 className="text-xl font-semibold text-gray-700">{patientToEdit ? 'Editar Paciente' : 'Nuevo Paciente'}</h2>
      
      <div className="space-y-4">
        <div>
            <label htmlFor="name" className="block text-sm font-medium text-gray-600 mb-1">Nombre del paciente</label>
            <input type="text" id="name" value={name} onChange={e => setName(e.target.value)} placeholder="Ej: Juan Pérez" className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500" />
        </div>
        <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="age" className="block text-sm font-medium text-gray-600 mb-1">Edad</label>
              <input type="number" id="age" value={age} onChange={e => setAge(e.target.value)} placeholder="Ej: 55" className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500" />
            </div>
            <div>
              <label htmlFor="restingHr" className="block text-sm font-medium text-gray-600 mb-1">FC Reposo</label>
              <input type="number" id="restingHr" value={restingHr} onChange={e => setRestingHr(e.target.value)} placeholder="Ej: 65" className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500" />
            </div>
        </div>
        <div>
            <label htmlFor="rehabPhase" className="block text-sm font-medium text-gray-600 mb-1">Fase de Rehabilitación</label>
            <select id="rehabPhase" value={rehabPhase} onChange={e => { setRehabPhase(e.target.value as RehabPhase); setZones(null); }} className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white">
                <option value="II">Fase II (Supervisada)</option>
                <option value="III">Fase III (Mantenimiento)</option>
            </select>
        </div>
      </div>
      
      <button onClick={handleCalculate} disabled={isFormInvalid} className="w-full bg-blue-600 text-white font-bold py-3 px-4 rounded-lg hover:bg-blue-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed">
        {zones ? 'Recalcular Zonas FC' : 'Calcular Zonas FC'}
      </button>

      {zones && (
        <div className="space-y-4 pt-4 border-t">
            <h3 className="font-semibold text-gray-800 text-center">Zonas de Entrenamiento (Fórmula de Carbonell)</h3>
            <div className="overflow-x-auto">
                <table className="w-full text-sm text-left text-gray-600">
                    <thead className="text-xs text-gray-700 uppercase bg-gray-100">
                        <tr>
                            <th scope="col" className="px-4 py-2">Zona</th>
                            <th scope="col" className="px-4 py-2">% Intensidad</th>
                            <th scope="col" className="px-4 py-2 text-right">FC Objetivo</th>
                        </tr>
                    </thead>
                    <tbody>
                        {zones.map(zone => (
                        <tr key={zone.name} className="bg-white border-b">
                            <td className="px-4 py-3 font-medium text-gray-900 flex items-center"><span className="w-3 h-3 rounded-full mr-2" style={{backgroundColor: zone.color}}></span>{zone.name}</td>
                            <td className="px-4 py-3">{zone.intensity}</td>
                            <td className="px-4 py-3 text-right font-semibold text-blue-600">{zone.targetHrRange}</td>
                        </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 bg-gray-50 rounded-lg">
                <div className="w-40 h-40">
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                            <Pie data={chartData} cx="50%" cy="50%" innerRadius={45} outerRadius={60} paddingAngle={2} dataKey="value" stroke="none">
                                {chartData.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} />)}
                                <Label value={totalTargetHrRange} position="center" className="fill-gray-700 text-xl font-bold" />
                            </Pie>
                        </PieChart>
                    </ResponsiveContainer>
                </div>
                <div className="flex-1 text-center sm:text-left">
                    <h3 className="font-semibold text-gray-800">Rango Total Objetivo</h3>
                    <p className="text-gray-600 text-sm">Fase de Rehabilitación: <span className="font-medium">{REHAB_PHASES[rehabPhase].name}</span></p>
                </div>
            </div>
            <div className="flex gap-4">
                {patientToEdit && (
                    <button onClick={handleDelete} className="w-1/3 bg-red-50 hover:bg-red-100 text-red-600 font-bold py-3 px-4 rounded-lg transition-colors flex items-center justify-center gap-2">
                        <TrashIcon className="w-5 h-5" /> Eliminar
                    </button>
                )}
                <button onClick={handleSave} className="flex-grow bg-green-600 text-white font-bold py-3 px-4 rounded-lg hover:bg-green-700 transition-colors">
                    {patientToEdit ? 'Actualizar Paciente' : 'Guardar Paciente'}
                </button>
            </div>
        </div>
      )}
    </div>
  );
};


const Dashboard: React.FC<{
  patients: Patient[];
  onAddNew: () => void;
  onSelectPatient: (patient: Patient) => void;
}> = ({ patients, onAddNew, onSelectPatient }) => {

    const actionButtons = [
        { label: 'Registrar paciente', icon: <UserPlusIcon />, action: onAddNew },
        { label: 'Ver pacientes', icon: <UsersIcon />, action: () => {} }, // This view is the default
        { label: 'Iniciar sesión', icon: <HeartPulseIcon />, action: () => alert('Función no implementada') },
        { label: 'Reportes', icon: <ChartBarIcon />, action: () => alert('Función no implementada') },
    ];

    return (
        <div>
            <div className="p-4">
                <div className="grid grid-cols-2 gap-4">
                    {actionButtons.map(btn => (
                        <button key={btn.label} onClick={btn.action} className="bg-blue-50 hover:bg-blue-100 text-blue-800 font-medium p-3 rounded-xl flex flex-col items-center justify-center text-center space-y-2 transition-colors duration-200 shadow-sm hover:shadow-md">
                            <div className="w-8 h-8">{btn.icon}</div>
                            <span className="text-xs sm:text-sm">{btn.label}</span>
                        </button>
                    ))}
                </div>
            </div>
            <hr className="border-gray-200" />
            <div className="p-4">
                <h2 className="text-lg font-semibold text-gray-700 mb-3">Lista de Pacientes</h2>
                {patients.length > 0 ? (
                    <ul className="space-y-3">
                        {patients.map(p => (
                            <li key={p.id} onClick={() => onSelectPatient(p)} className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 hover:border-blue-500 hover:shadow-md cursor-pointer transition-all">
                                <div className="flex justify-between items-center">
                                    <div>
                                        <p className="font-semibold text-gray-800">{p.name}</p>
                                        <p className="text-sm text-gray-500">{p.age} años - FC Reposo: {p.restingHr} lpm</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-sm text-gray-500">{REHAB_PHASES[p.rehabPhase].name}</p>
                                        <p className="text-sm font-medium text-blue-600">Ver Zonas</p>
                                    </div>
                                </div>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <div className="text-center py-10 px-4 bg-gray-100 rounded-lg">
                        <p className="text-gray-500">No hay pacientes registrados.</p>
                        <p className="text-sm text-gray-400 mt-1">Haga clic en "Registrar paciente" para comenzar.</p>
                    </div>
                )}
            </div>
        </div>
    );
};


// --- MAIN APP COMPONENT ---
export default function App() {
  const [patients, setPatients] = useLocalStorage<Patient[]>('rehaCardioPatients', []);
  const [view, setView] = useState<View>('dashboard');
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);

  const handleAddNew = () => {
    setSelectedPatient(null);
    setView('calculator');
  };

  const handleSelectPatient = (patient: Patient) => {
    setSelectedPatient(patient);
    setView('calculator');
  };

  const handleSavePatient = (patientData: Omit<Patient, 'id'> & { id?: string }) => {
    if (patientData.id) { // Update existing
      setPatients(patients.map(p => p.id === patientData.id ? { ...p, ...patientData } : p));
    } else { // Add new
      setPatients([...patients, { ...patientData, id: new Date().toISOString() }]);
    }
    setView('dashboard');
    setSelectedPatient(null);
  };

  const handleDeletePatient = (id: string) => {
    setPatients(patients.filter(p => p.id !== id));
    setView('dashboard');
    setSelectedPatient(null);
  };

  const handleBack = () => {
    setView('dashboard');
    setSelectedPatient(null);
  }

  return (
    <div className="bg-gray-200 min-h-screen flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-sm mx-auto bg-gray-50 rounded-[2.5rem] shadow-2xl overflow-hidden border-8 border-black">
        <div className="bg-white h-[840px] w-full overflow-y-auto">
          <Header 
            title={view === 'dashboard' ? 'RehaCardio' : 'Calculadora'} 
            showBackButton={view === 'calculator'}
            onBack={handleBack}
          />
          {view === 'dashboard' ? (
            <Dashboard 
              patients={patients}
              onAddNew={handleAddNew}
              onSelectPatient={handleSelectPatient}
            />
          ) : (
            <PatientCalculator 
              patientToEdit={selectedPatient}
              onSave={handleSavePatient}
              onDelete={handleDeletePatient}
              onBack={handleBack}
            />
          )}
        </div>
      </div>
    </div>
  );
}