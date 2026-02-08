// src/App.jsx
import React, { useState, useMemo, useEffect } from 'react';
import { initializeApp } from "firebase/app";
import { 
  getFirestore, collection, doc, setDoc, deleteDoc, 
  onSnapshot, query, orderBy, writeBatch, addDoc, serverTimestamp, where, getDocs 
} from "firebase/firestore";
import { 
  getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut, sendPasswordResetEmail,
  GoogleAuthProvider, signInWithPopup
} from "firebase/auth";
import { 
  Database, Activity, Search, Trash2, Save, X, 
  PlusCircle, Edit3, LogOut, ShoppingCart, History,
  AlertTriangle, CheckCircle, Clock, Menu, Download, ExternalLink
} from 'lucide-react';

// --- CONFIGURATION ---
// PASTE YOUR FIREBASE CONFIG HERE
const firebaseConfig = {
  apiKey: "AIzaSyAGPXdn3yPf3rIrAxcaee8n6-o8U0db3PM",
  authDomain: "healthspan-database-manager.firebaseapp.com",
  projectId: "healthspan-database-manager",
  storageBucket: "healthspan-database-manager.appspot.com",
  messagingSenderId: "1071060962369", // This is optional, but good to have
  appId: "PASTE_APP_ID_HERE"
};

// Initialize Firebase
let db, auth;
try {
  const app = initializeApp(firebaseConfig);
  db = getFirestore(app);
  auth = getAuth(app);
} catch (e) {
  console.warn("Firebase config missing. App waiting for config.");
}

// --- HELPER COMPONENTS ---

const Badge = ({ children, color = "gray" }) => {
  const colors = {
    gray: "bg-slate-100 text-slate-600",
    green: "bg-emerald-100 text-emerald-700",
    blue: "bg-blue-100 text-blue-700",
    yellow: "bg-amber-100 text-amber-700",
    red: "bg-red-100 text-red-700"
  };
  return <span className={`px-2 py-1 rounded-md text-xs font-bold uppercase tracking-wider ${colors[color] || colors.gray}`}>{children}</span>;
};

const TIME_OPTIONS = [
  "Pre-Breakfast",
  "With Breakfast",
  "Pre-Lunch",
  "With Lunch",
  "Pre-Dinner",
  "With Dinner",
  "At Bedtime"
];

export default function App() {
  // --- STATE ---
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [supplements, setSupplements] = useState([]);
  const [logs, setLogs] = useState([]); // Stores history for selected item
  const [dataLoading, setDataLoading] = useState(false);
  
  // Login Inputs
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');

  // UI State
  const [activeTab, setActiveTab] = useState('inventory'); // inventory, history
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedItem, setSelectedItem] = useState(null);
  const [filterStatus, setFilterStatus] = useState('All');
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState(null);
  const [viewingHistory, setViewingHistory] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // --- AUTH ---
  useEffect(() => {
    if (!auth) { setAuthLoading(false); return; }
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!auth) return;
    setAuthLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setAuthError(err.message);
      setAuthLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!email) {
      alert("Please enter your email address in the box above, then click 'Forgot?'.");
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email);
      alert("Password reset email sent! Check your inbox.");
      setAuthError(""); 
    } catch (err) {
      setAuthError(err.message);
    }
  };

  const handleGoogleLogin = async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      setAuthError(err.message);
    }
  };

  // --- DATA SYNC ---
  useEffect(() => {
    if (!user || !db) return;
    setDataLoading(true);
    
    // Listen to current inventory
    const ref = collection(db, 'users', user.uid, 'supplements');
    const q = query(ref, orderBy('name'));
    
    const unsub = onSnapshot(q, (snapshot) => {
      const items = snapshot.docs.map(d => d.data());
      setSupplements(items);
      setDataLoading(false);
    });
    return () => unsub();
  }, [user]);

  // Fetch History for a specific item
  const fetchHistory = async (itemId) => {
    if (!user || !db) return;
    const ref = collection(db, 'users', user.uid, 'supplements', itemId.toString(), 'logs');
    const q = query(ref, orderBy('date', 'desc'));
    const snap = await getDocs(q);
    setLogs(snap.docs.map(d => d.data()));
    setViewingHistory(true);
  };

  // --- ACTIONS ---

  // 1. SAVE EDIT (With Audit Log)
  const handleSaveEdit = async () => {
    if (!user || !db) return;
    
    // Detect changes to log them
    const original = selectedItem;
    const batch = writeBatch(db);
    
    // Ref to main item
    const itemRef = doc(db, 'users', user.uid, 'supplements', editForm.id.toString());
    batch.set(itemRef, editForm);

    // Check for Dosage Change
    if (original.dosage !== editForm.dosage) {
      const logRef = doc(collection(db, 'users', user.uid, 'supplements', editForm.id.toString(), 'logs'));
      batch.set(logRef, {
        type: 'dosage_change',
        prev: original.dosage,
        new: editForm.dosage,
        date: new Date().toISOString(),
        note: `Changed from ${original.dosage} to ${editForm.dosage}`
      });
    }

    // Check for Status Change
    if (original.status !== editForm.status) {
      const logRef = doc(collection(db, 'users', user.uid, 'supplements', editForm.id.toString(), 'logs'));
      batch.set(logRef, {
        type: 'status_change',
        prev: original.status,
        new: editForm.status,
        date: new Date().toISOString(),
        note: `Status changed to ${editForm.status}`
      });
    }

    await batch.commit();
    setSelectedItem(editForm);
    setIsEditing(false);
  };

  // 2. LOG A PURCHASE (New Feature)
  const handleRestock = async (item) => {
    if (!window.confirm(`Log a purchase/restock for ${item.name}?`)) return;
    
    const logRef = await addDoc(collection(db, 'users', user.uid, 'supplements', item.id.toString(), 'logs'), {
      type: 'purchase',
      vendor: item.productName || item.vendor, // Fallback for legacy data
      date: new Date().toISOString(),
      note: 'Restock logged'
    });
    alert("Purchase logged to history.");
  };

  // 3. EXPORT TO CSV
  const handleExportCSV = () => {
    // 1. Updated Column Order
    const headers = ["Name", "Alt Names", "Function", "Interactions", "Evidence", "Status", "Dose", "Time(s) of Dose", "Dose/Day", "Product Name", "Product Link"];
    
    const rows = supplements.map(s => [
      s.name, s.altNames || '', s.function || '', s.interactions || '', s.evidence || '', 
      s.status, s.dosage, (s.timesOfDay || []).join('; '), s.dosePerDay || '', 
      s.productName || s.vendor || '', s.productLink || ''
    ].map(field => `"${(field || '').toString().replace(/"/g, '""')}"`).join(',')); // Escape quotes for CSV format

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `healthspan_export_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleAddNew = async () => {
    const newId = Date.now(); // Simple ID generation
    const newItem = {
      id: newId,
      name: "New Supplement",
      status: "Researching",
      dosage: "TBD",
      timesOfDay: [], // Array for multiple selections
      dosePerDay: "",
      productName: "",
      productLink: "",
      started: new Date().toISOString().split('T')[0]
    };
    setEditForm(newItem);
    setSelectedItem(newItem); // Temporarily set for UI
    setIsEditing(true);
  };

  // Helper to calculate Dose/Day based on selections
  const updateDoseCalculation = (currentDosage, currentTimes) => {
    const count = currentTimes.length;
    if (count === 0) return "0";
    if (count === 1) return currentDosage;
    return `${count} x ${currentDosage}`;
  };

  const handleTimeToggle = (time) => {
    const currentTimes = editForm.timesOfDay || [];
    let newTimes;
    if (currentTimes.includes(time)) {
      newTimes = currentTimes.filter(t => t !== time);
    } else {
      newTimes = [...currentTimes, time];
    }
    
    setEditForm({
      ...editForm,
      timesOfDay: newTimes,
      dosePerDay: updateDoseCalculation(editForm.dosage, newTimes)
    });
  };

  const handleDelete = async (id) => {
    if(!confirm("Delete permanently? This destroys history too.")) return;
    await deleteDoc(doc(db, 'users', user.uid, 'supplements', id.toString()));
    setSelectedItem(null);
  };

  // --- COMPUTED ---
  const filteredItems = useMemo(() => {
    return supplements.filter(s => 
      (filterStatus === 'All' || s.status === filterStatus) &&
      (s.name.toLowerCase().includes(searchTerm.toLowerCase()))
    );
  }, [supplements, filterStatus, searchTerm]);

  // --- RENDER ---

  if (authLoading) return <div className="p-10 flex justify-center text-slate-500">Initializing Secure Context...</div>;

  // LOGIN VIEW
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-md border border-slate-100">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-3 bg-blue-600 rounded-lg"><Activity className="text-white" /></div>
            <h1 className="text-2xl font-bold text-slate-800">Healthspan DB</h1>
          </div>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-slate-600 mb-1">Email</label>
              <input type="email" value={email} onChange={e=>setEmail(e.target.value)} 
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" placeholder="you@example.com" />
            </div>
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="block text-sm font-semibold text-slate-600">Password</label>
                <button type="button" onClick={handlePasswordReset} className="text-xs text-blue-600 hover:underline">Forgot?</button>
              </div>
              <input type="password" value={password} onChange={e=>setPassword(e.target.value)} 
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg outline-none" placeholder="••••••••" />
            </div>
            {authError && <div className="text-red-500 text-sm bg-red-50 p-2 rounded">{authError}</div>}
            <button type="submit" className="w-full py-3 bg-slate-900 text-white font-bold rounded-lg hover:bg-blue-600 transition-all">Secure Login</button>
          </form>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-slate-200"></div></div>
            <div className="relative flex justify-center text-sm"><span className="px-2 bg-white text-slate-500">Or continue with</span></div>
          </div>

          <button type="button" onClick={handleGoogleLogin} className="w-full py-3 bg-white border border-slate-300 text-slate-700 font-bold rounded-lg hover:bg-slate-50 transition-all flex items-center justify-center gap-2">
            <span className="font-bold text-blue-600">G</span> Sign in with Google
          </button>

          {(!firebaseConfig.apiKey || firebaseConfig.apiKey.includes("PASTE")) && 
            <div className="mt-4 p-3 bg-amber-50 text-amber-800 text-xs rounded border border-amber-200">
              ⚠️ Config Required: Edit App.jsx and paste your Firebase keys.
            </div>
          }
        </div>
      </div>
    );
  }

  // DASHBOARD VIEW
  return (
    <div className="flex h-screen bg-slate-50 text-slate-800 overflow-hidden font-sans">

      {/* MOBILE OVERLAY */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 bg-black/50 z-20 md:hidden" onClick={() => setMobileMenuOpen(false)} />
      )}
      
      {/* SIDEBAR */}
      <aside className={`fixed inset-y-0 left-0 z-30 w-64 bg-slate-900 text-slate-300 flex flex-col shadow-2xl transition-transform duration-300 ease-in-out md:relative md:translate-x-0 ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="p-6 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
          <Activity className="text-blue-500" />
          <span className="font-bold text-white tracking-tight">Healthspan DB</span>
          </div>
          <button onClick={() => setMobileMenuOpen(false)} className="md:hidden text-slate-500 hover:text-white"><X size={20} /></button>
        </div>
        
        <nav className="flex-1 p-4 space-y-2">
          <button onClick={()=>{setActiveTab('inventory'); setMobileMenuOpen(false);}} 
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${activeTab === 'inventory' ? 'bg-blue-600 text-white shadow-lg' : 'hover:bg-slate-800'}`}>
            <Database size={18} /> Inventory
          </button>
          
          <div className="pt-4 pb-2 pl-4 text-xs font-bold uppercase text-slate-600 tracking-wider">Stats</div>
          <div className="px-4 py-2 flex justify-between text-sm">
            <span>Active Items</span>
            <span className="text-white font-mono">{supplements.filter(s=>s.status==='Using').length}</span>
          </div>
        </nav>

        <div className="p-4 border-t border-slate-800">
          <div className="flex items-center gap-3 text-xs text-slate-500 mb-3">
            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
            Encrypted Connection
          </div>
          <button onClick={() => signOut(auth)} className="w-full flex items-center justify-center gap-2 py-2 bg-slate-800 hover:bg-red-900/50 text-slate-400 hover:text-red-400 rounded-lg text-sm transition-colors">
            <LogOut size={16} /> Sign Out
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="flex-1 flex flex-col overflow-hidden relative">
        {/* HEADER */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 md:px-6 shadow-sm z-10">
          <div className="flex items-center gap-4 flex-1 md:w-96 md:flex-none">
            <button onClick={() => setMobileMenuOpen(true)} className="md:hidden text-slate-500 hover:text-slate-700">
              <Menu size={24} />
            </button>
            <Search className="text-slate-400" size={20} />
            <input 
              type="text" 
              placeholder="Search supplements, vendors..." 
              className="bg-transparent outline-none w-full text-sm font-medium text-slate-700"
              onChange={e => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <button onClick={handleExportCSV} className="hidden md:flex items-center gap-2 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 px-4 py-2 rounded-full text-sm font-bold transition-all">
              <Download size={16} /> Export CSV
            </button>
            <button onClick={handleAddNew} className="flex items-center gap-2 bg-slate-900 hover:bg-blue-600 text-white px-4 py-2 rounded-full text-sm font-bold transition-all shadow-lg hover:shadow-blue-500/20">
              <PlusCircle size={16} /> <span className="hidden md:inline">Add Item</span>
            </button>
          </div>
        </header>

        {/* CONTENT AREA */}
        <div className="flex-1 overflow-auto p-6">
          
          {/* Filters */}
          <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
            {['All', 'Using', 'Researching', 'Paused'].map(status => (
              <button 
                key={status}
                onClick={() => setFilterStatus(status)}
                className={`px-4 py-2 rounded-full text-sm font-bold whitespace-nowrap transition-all ${filterStatus === status ? 'bg-slate-800 text-white shadow-md' : 'bg-white text-slate-500 border border-slate-200 hover:border-blue-400'}`}
              >
                {status}
              </button>
            ))}
          </div>

          <div className="flex gap-6 h-full items-start">
            
            {/* LEFT: LIST */}
            <div className="flex-1 bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col min-h-[500px]">
              <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex text-xs font-bold text-slate-400 uppercase tracking-wider">
                <div className="w-1/3 pl-2">Name</div>
                <div className="w-1/4">Status</div>
                <div className="w-1/4">Dosage</div>
                <div className="flex-1">Vendor</div>
              </div>
              <div className="overflow-auto flex-1">
                {filteredItems.map(item => (
                  <div 
                    key={item.id} 
                    onClick={() => { setSelectedItem(item); setIsEditing(false); setViewingHistory(false); }}
                    className={`flex items-center p-4 border-b border-slate-50 cursor-pointer transition-colors ${selectedItem?.id === item.id ? 'bg-blue-50 border-blue-100' : 'hover:bg-slate-50'}`}
                  >
                    <div className="w-1/3 pl-2 font-semibold text-slate-700">{item.name}</div>
                    <div className="w-1/4">
                      <Badge color={item.status === 'Using' ? 'green' : item.status === 'Paused' ? 'yellow' : 'gray'}>
                        {item.status}
                      </Badge>
                    </div>
                    <div className="w-1/4 text-sm text-slate-600">{item.dosage || '-'}</div>
                    <div className="flex-1 text-sm text-slate-500 truncate">{item.vendor}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* RIGHT: DETAIL PANEL */}
            {selectedItem && (
              <div className="w-full md:w-96 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden flex flex-col animate-in slide-in-from-right duration-300 absolute inset-0 z-20 md:static">
                
                {/* Detail Header */}
                <div className="p-6 border-b border-slate-100 relative">
                  <div className="absolute top-4 right-4 flex gap-2">
                    {!isEditing && (
                      <button onClick={() => { 
                        // Migration logic for legacy items when opening Edit
                        setEditForm({
                          ...selectedItem,
                          timesOfDay: selectedItem.timesOfDay || (selectedItem.timeOfDay ? [selectedItem.timeOfDay] : []),
                          productName: selectedItem.productName || selectedItem.vendor || ''
                        }); 
                        setIsEditing(true); 
                      }} className="p-2 hover:bg-slate-100 rounded-full text-slate-400 hover:text-blue-600 transition-colors">
                        <Edit3 size={18} />
                      </button>
                    )}
                    <button onClick={() => setSelectedItem(null)} className="p-2 hover:bg-slate-100 rounded-full text-slate-400">
                      <X size={18} />
                    </button>
                  </div>
                  
                  {isEditing ? (
                    <input 
                      value={editForm.name} 
                      onChange={e => setEditForm({...editForm, name: e.target.value})}
                      className="text-2xl font-bold text-slate-800 bg-slate-50 border-b-2 border-blue-500 w-full outline-none" 
                    />
                  ) : (
                    <h2 className="text-2xl font-bold text-slate-800 pr-12">{selectedItem.name}</h2>
                  )}
                </div>

                {/* EDIT MODE */}
                {isEditing ? (
                  <div className="p-6 space-y-4 overflow-auto flex-1">
                    <div>
                      <label className="text-xs font-bold text-slate-500 uppercase">Status</label>
                      <select 
                        value={editForm.status} 
                        onChange={e => setEditForm({...editForm, status: e.target.value})}
                        className="w-full mt-1 p-2 bg-slate-50 rounded border border-slate-200"
                      >
                        <option>Using</option>
                        <option>Researching</option>
                        <option>Paused</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-500 uppercase">Dosage</label>
                      <input className="w-full mt-1 p-2 bg-slate-50 rounded border border-slate-200" 
                        value={editForm.dosage} 
                        onChange={e => setEditForm({
                          ...editForm, 
                          dosage: e.target.value,
                          dosePerDay: updateDoseCalculation(e.target.value, editForm.timesOfDay || [])
                        })} 
                      />
                    </div>
                    
                    {/* 2. Multi-select Time Dropdown Replacement */}
                    <div>
                      <label className="text-xs font-bold text-slate-500 uppercase">Time(s) of Dose</label>
                      <div className="mt-2 grid grid-cols-1 gap-2 bg-slate-50 p-3 rounded border border-slate-200 max-h-40 overflow-y-auto">
                        {TIME_OPTIONS.map(time => (
                          <label key={time} className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer hover:text-blue-600">
                            <input 
                              type="checkbox" 
                              checked={(editForm.timesOfDay || []).includes(time)}
                              onChange={() => handleTimeToggle(time)}
                              className="rounded text-blue-600 focus:ring-blue-500"
                            />
                            {time}
                          </label>
                        ))}
                      </div>
                      <div className="mt-1 text-xs text-blue-600 font-semibold">
                        Daily Total: {editForm.dosePerDay || '0'}
                      </div>
                    </div>

                    {/* 3. Product Fields */}
                    <div className="grid grid-cols-1 gap-2">
                      <div>
                        <label className="text-xs font-bold text-slate-500 uppercase">Product Name</label>
                        <input className="w-full mt-1 p-2 bg-slate-50 rounded border border-slate-200" 
                          value={editForm.productName} onChange={e => setEditForm({...editForm, productName: e.target.value})} />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-slate-500 uppercase">Product Link (URL)</label>
                        <input className="w-full mt-1 p-2 bg-slate-50 rounded border border-slate-200 text-sm text-blue-600" placeholder="https://..."
                          value={editForm.productLink} onChange={e => setEditForm({...editForm, productLink: e.target.value})} />
                      </div>
                    </div>
                    
                    <div className="pt-4 border-t border-slate-100">
                      <label className="text-xs font-bold text-slate-500 uppercase">Function / Purpose</label>
                      <input className="w-full mt-1 p-2 bg-slate-50 rounded border border-slate-200" placeholder="e.g. Sleep, NAD+ Booster"
                        value={editForm.function} onChange={e => setEditForm({...editForm, function: e.target.value})} />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-500 uppercase">Evidence / Notes</label>
                      <textarea className="w-full mt-1 p-2 bg-slate-50 rounded border border-slate-200 text-sm" rows="2" placeholder="e.g. Study X showed 10% increase..."
                        value={editForm.evidence} onChange={e => setEditForm({...editForm, evidence: e.target.value})} />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-500 uppercase">Interactions</label>
                      <input className="w-full mt-1 p-2 bg-slate-50 rounded border border-slate-200" placeholder="e.g. Take with fat, Avoid caffeine"
                        value={editForm.interactions} onChange={e => setEditForm({...editForm, interactions: e.target.value})} />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-500 uppercase">Alternate Names</label>
                      <input className="w-full mt-1 p-2 bg-slate-50 rounded border border-slate-200" placeholder="e.g. B3, Niacin"
                        value={editForm.altNames} onChange={e => setEditForm({...editForm, altNames: e.target.value})} />
                    </div>

                    <div className="pt-4 flex gap-2">
                      <button onClick={handleSaveEdit} className="flex-1 bg-blue-600 text-white py-2 rounded-lg font-bold hover:bg-blue-700">Save Changes</button>
                      {editForm.id && <button onClick={() => handleDelete(editForm.id)} className="px-4 py-2 border border-red-200 text-red-500 rounded-lg hover:bg-red-50"><Trash2 size={18} /></button>}
                    </div>
                  </div>
                ) : (
                  /* READ MODE */
                  <div className="flex flex-col h-full">
                    <div className="p-6 space-y-6 overflow-auto">
                      
                      {/* Quick Actions */}
                      <div className="flex gap-2">
                         <button onClick={() => handleRestock(selectedItem)} 
                            className="flex-1 flex items-center justify-center gap-2 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg border border-emerald-200 text-sm font-bold transition-colors">
                            <ShoppingCart size={16} /> Log Restock
                         </button>
                         <button onClick={() => fetchHistory(selectedItem.id)} 
                            className="px-3 py-2 bg-slate-50 text-slate-600 hover:bg-slate-100 rounded-lg border border-slate-200 text-sm font-bold transition-colors">
                            <History size={16} />
                         </button>
                      </div>

                      {/* Main Details */}
                      <div className="grid grid-cols-2 gap-4">
                        <div className="p-3 bg-slate-50 rounded-xl">
                          <div className="text-xs text-slate-400 font-bold uppercase mb-1">Dosage</div>
                          <div className="font-semibold text-slate-800">{selectedItem.dosage}</div>
                          {selectedItem.dosePerDay && <div className="text-xs text-slate-500 mt-1">Daily: {selectedItem.dosePerDay}</div>}
                        </div>
                        <div className="p-3 bg-slate-50 rounded-xl">
                          <div className="text-xs text-slate-400 font-bold uppercase mb-1">Time</div>
                          <div className="font-semibold text-slate-800 text-sm">
                            {(selectedItem.timesOfDay && selectedItem.timesOfDay.length > 0) 
                              ? selectedItem.timesOfDay.join(', ') 
                              : (selectedItem.timeOfDay || 'Anytime')}
                          </div>
                        </div>
                      </div>

                      <div>
                        <div className="text-xs text-slate-400 font-bold uppercase mb-1">Product</div>
                        <div className="font-medium text-slate-800 flex items-center gap-1">
                          {selectedItem.productLink ? (
                            <a href={selectedItem.productLink} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline flex items-center gap-1">
                              {selectedItem.productName || selectedItem.vendor || 'Link'} <ExternalLink size={12} />
                            </a>
                          ) : (
                            <span>{selectedItem.productName || selectedItem.vendor || 'Unknown'}</span>
                          )}
                        </div>
                      </div>

                      {(selectedItem.function || selectedItem.evidence || selectedItem.interactions) && (
                        <div className="border-t border-slate-100 pt-4 space-y-3">
                          <h3 className="font-bold text-slate-800 text-sm">Clinical Data</h3>
                          {selectedItem.function && <div><span className="text-xs font-bold text-slate-500 uppercase">Function:</span> <span className="text-sm text-slate-700">{selectedItem.function}</span></div>}
                          {selectedItem.interactions && <div><span className="text-xs font-bold text-slate-500 uppercase">Interactions:</span> <span className="text-sm text-slate-700">{selectedItem.interactions}</span></div>}
                          {selectedItem.evidence && <div className="bg-blue-50 p-3 rounded-lg text-sm text-blue-800 italic">"{selectedItem.evidence}"</div>}
                          {selectedItem.altNames && <div className="text-xs text-slate-400">AKA: {selectedItem.altNames}</div>}
                        </div>
                      )}

                      {/* HISTORY VIEW OVERLAY */}
                      {viewingHistory && (
                        <div className="mt-4 border-t border-slate-100 pt-4">
                           <div className="flex justify-between items-center mb-2">
                             <h3 className="font-bold text-slate-800">History Log</h3>
                             <button onClick={() => setViewingHistory(false)} className="text-xs text-blue-500">Close</button>
                           </div>
                           <div className="space-y-3 max-h-48 overflow-auto pr-2">
                             {logs.length === 0 && <div className="text-sm text-slate-400 italic">No history found.</div>}
                             {logs.map((log, i) => (
                               <div key={i} className="text-sm border-l-2 border-slate-200 pl-3 py-1">
                                 <div className="text-xs text-slate-400">{new Date(log.date).toLocaleDateString()}</div>
                                 <div className="font-medium text-slate-700">
                                   {log.type === 'purchase' && <span className="text-emerald-600 flex items-center gap-1"><ShoppingCart size={12}/> Restocked</span>}
                                   {log.type === 'dosage_change' && <span className="text-blue-600 flex items-center gap-1"><Activity size={12}/> Dose: {log.prev} → {log.new}</span>}
                                   {log.type === 'status_change' && <span className="text-amber-600">Status: {log.prev} → {log.new}</span>}
                                 </div>
                               </div>
                             ))}
                           </div>
                        </div>
                      )}

                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}