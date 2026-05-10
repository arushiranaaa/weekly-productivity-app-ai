/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged, 
  User as FirebaseUser,
  signOut
} from 'firebase/auth';
import { 
  doc, 
  getDoc, 
  setDoc, 
  updateDoc, 
  collection, 
  query, 
  where, 
  onSnapshot,
  orderBy,
  addDoc
} from 'firebase/firestore';
import { auth, db } from './lib/firebase';
import { UserProfile, Task, EnergyLevel, ChatMessage } from './types';
import { 
  Zap, 
  LogOut, 
  Plus, 
  Moon, 
  Sun, 
  BrainCircuit, 
  Wind,
  Calendar,
  Sparkles,
  MessageSquare,
  ArrowRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { parseBrainDump, generateMicroBites, generateAutoDraft, generateWeeklyNarrative } from './lib/gemini';
import Markdown from 'react-markdown';

// Utility for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export default function App() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [isUnloadOpen, setIsUnloadOpen] = useState(false);
  const [activeChatTask, setActiveChatTask] = useState<Task | null>(null);
  const [showNarrative, setShowNarrative] = useState(false);
  const [narrativeContent, setNarrativeContent] = useState<string>('');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        const userDoc = await getDoc(doc(db, 'users', u.uid));
        if (userDoc.exists()) {
          setProfile(userDoc.data() as UserProfile);
        } else {
          const newProfile: UserProfile = {
            uid: u.uid,
            displayName: u.displayName,
            email: u.email,
            currentEnergy: 'Medium',
            onboardingComplete: false
          };
          await setDoc(doc(db, 'users', u.uid), newProfile);
          setProfile(newProfile);
        }
      } else {
        setProfile(null);
        setTasks([]);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(db, 'users', user.uid, 'tasks'),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const taskList = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as Task));
      setTasks(taskList);
    });

    return () => unsubscribe();
  }, [user]);

  const handleLogin = async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("Login failed", error);
    }
  };

  const handleLogout = () => signOut(auth);

  const updateEnergy = async (energy: EnergyLevel) => {
    if (!user || !profile) return;
    await updateDoc(doc(db, 'users', user.uid), { currentEnergy: energy });
    setProfile({ ...profile, currentEnergy: energy });
  };

  const toggleTask = async (task: Task) => {
    if (!user) return;
    const newStatus = task.status === 'todo' ? 'done' : 'todo';
    await updateDoc(doc(db, 'users', user.uid, 'tasks', task.id), { status: newStatus });
  };

  const smartPivot = async () => {
    if (!user || tasks.length === 0) return;
    const updates = tasks.filter(t => t.status === 'todo').map(t => 
      updateDoc(doc(db, 'users', user.uid, 'tasks', t.id), { 
        scheduledAt: new Date().toISOString(),
        energyLevel: 'Low'
      })
    );
    await Promise.all(updates);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050505] flex items-center justify-center">
        <motion.div 
          animate={{ opacity: [0.3, 1, 0.3] }}
          transition={{ repeat: Infinity, duration: 2 }}
          className="text-[10px] uppercase tracking-[0.4em] font-serif italic text-white/50"
        >
          Aligning State...
        </motion.div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#050505] text-[#F5F5F5] flex flex-col items-center justify-center p-12 text-center relative overflow-hidden font-sans">
        <div className="absolute inset-0 border-[24px] border-white/[0.02] pointer-events-none" />
        
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-12 z-10"
        >
          <div className="space-y-4">
            <p className="text-[11px] uppercase tracking-[0.4em] text-brand font-semibold italic">Executive Companion</p>
            <h1 className="text-8xl md:text-9xl font-serif leading-none tracking-tight text-white italic">
              FlowState
            </h1>
            <p className="text-white/40 text-sm md:text-base max-w-md mx-auto uppercase tracking-[0.2em] font-light">
              Sophisticated productivity for the <br/> creative intellect.
            </p>
          </div>

          <motion.button
            whileHover={{ letterSpacing: '0.3em', backgroundColor: '#F27D26', color: '#000' }}
            onClick={handleLogin}
            className="z-10 px-12 py-5 border border-brand text-brand text-[11px] uppercase tracking-[0.2em] font-bold transition-all duration-500"
          >
            Authenticate
          </motion.button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050505] text-[#F5F5F5] font-sans selection:bg-brand/30 flex flex-col">
      {/* Top Navigation */}
      <nav className="h-20 border-b border-white/10 flex items-center justify-between px-12 sticky top-0 bg-[#050505]/80 backdrop-blur-xl z-50">
        <div className="flex items-center gap-12">
          <span className="text-2xl font-serif italic tracking-tight text-white">FlowState</span>
          <div className="hidden md:flex gap-8 text-[11px] uppercase tracking-[0.2em] font-medium text-white/50">
            {(['Low', 'Medium', 'High'] as EnergyLevel[]).map((level) => (
              <button
                key={level}
                onClick={() => updateEnergy(level)}
                className={cn(
                  "transition-colors",
                  profile?.currentEnergy === level ? "text-brand border-b border-brand/50 pb-1" : "hover:text-white"
                )}
              >
                {level} Focus
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-6">
          <button onClick={handleLogout} className="h-10 w-10 rounded-full border border-white/20 flex items-center justify-center text-[10px] uppercase tracking-widest hover:bg-brand hover:text-black transition-all">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </nav>

      {/* Main Layout Grid */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Left Pane: Tasks & Input */}
        <div className="w-full md:w-[60%] border-r border-white/10 p-12 overflow-y-auto space-y-16">
          <div>
            <p className="text-[11px] uppercase tracking-[0.3em] text-brand mb-4 font-semibold italic">Weekly Alignment</p>
            <h2 className="text-7xl font-serif leading-[0.9] text-white">
              The Living <br/> Schedule
            </h2>
            
            <div className="mt-12 flex gap-4">
              <button 
                onClick={() => setIsUnloadOpen(true)}
                className="px-8 py-3 border border-white/20 text-[10px] uppercase tracking-[0.2em] font-bold hover:bg-white hover:text-black transition-all"
              >
                Unload Mind
              </button>
              <button 
                onClick={smartPivot}
                className="px-8 py-3 border border-brand/50 text-brand text-[10px] uppercase tracking-[0.2em] font-bold hover:bg-brand hover:text-black transition-all"
              >
                Recalibrate
              </button>
            </div>
          </div>

          <div className="space-y-8">
            <div className="flex items-baseline justify-between border-b border-white/5 pb-4">
              <h3 className="text-[11px] uppercase tracking-[0.2em] text-white/40">Active Flow</h3>
              <span className="text-[10px] text-white/20">{tasks.filter(t => t.status === 'todo').length} Items Remaining</span>
            </div>

            <div className="space-y-0 divide-y divide-white/5">
              <AnimatePresence mode="popLayout">
                {tasks.map((task) => (
                  <motion.div
                    key={task.id}
                    layout
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className={cn(
                      "group py-8 flex items-start gap-8 transition-all hover:bg-white/[0.02] -mx-4 px-4 rounded-sm",
                      task.status === 'done' && "opacity-30"
                    )}
                  >
                    <button 
                      onClick={() => toggleTask(task)}
                      className={cn(
                        "w-5 h-5 mt-1 border border-white/20 transition-all flex items-center justify-center",
                        task.status === 'done' ? "bg-brand border-brand" : "hover:border-brand"
                      )}
                    >
                      {task.status === 'done' && <Zap className="w-3 h-3 text-black" />}
                    </button>
                    
                    <div className="flex-1">
                      <h4 className={cn("text-lg font-serif italic tracking-wide transition-all", task.status === 'done' && "line-through")}>
                        {task.title}
                      </h4>
                      {task.description && (
                        <p className="text-xs text-white/40 mt-2 font-light leading-relaxed max-w-lg">{task.description}</p>
                      )}
                      
                      <div className="mt-4 flex gap-4 text-[9px] uppercase tracking-[0.2em] font-medium">
                        <span className="text-brand">{task.energyLevel} Intensity</span>
                        {task.vibe && <span className="text-white/20 italic">#{task.vibe}</span>}
                      </div>
                    </div>

                    <button 
                      onClick={() => setActiveChatTask(task)}
                      className="p-3 opacity-0 group-hover:opacity-100 border border-white/10 hover:border-brand transition-all rounded-sm"
                    >
                      <MessageSquare className="w-3 h-3 text-white/50" />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>

              {tasks.length === 0 && (
                <div className="py-20 text-center">
                  <p className="text-serif italic text-white/20 italic text-xl">The schedule is silent.</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Pane: Insights & Narrative */}
        <div className="w-full md:w-[40%] bg-white/[0.02] p-12 flex flex-col">
          <div className="mb-16">
            <h3 className="text-[11px] uppercase tracking-[0.25em] text-white/50 mb-8 border-b border-white/10 pb-2 inline-block">State Metrics</h3>
            <div className="grid grid-cols-1 gap-10">
              <div className="flex flex-col gap-2">
                <p className="text-[10px] uppercase tracking-widest text-white/30">Current Energy</p>
                <p className="text-2xl font-serif italic text-brand">{profile?.currentEnergy}</p>
              </div>
              <div className="flex flex-col gap-2">
                <p className="text-[10px] uppercase tracking-widest text-white/30">Focus Resilience</p>
                <div className="w-full h-1 bg-white/5 rounded-full mt-2 overflow-hidden">
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: profile?.currentEnergy === 'High' ? '90%' : profile?.currentEnergy === 'Medium' ? '60%' : '30%' }}
                    className="h-full bg-brand"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-auto space-y-8">
            <div className="p-8 border border-white/10 rounded-sm bg-gradient-to-br from-white/[0.05] to-transparent">
              <h4 className="font-serif italic text-2xl mb-4 text-white">Closing Ceremony</h4>
              <p className="text-xs text-white/40 leading-relaxed mb-8 font-light italic">
                Synthesize your weekly accomplishments into a narrative of growth and reflection.
              </p>
              <button 
                onClick={async () => {
                  const narrative = await generateWeeklyNarrative(tasks);
                  setNarrativeContent(narrative);
                  setShowNarrative(true);
                }}
                className="w-full py-4 border border-brand text-brand text-[10px] uppercase tracking-[0.2em] font-bold hover:bg-brand hover:text-black transition-all"
              >
                Synthesize Narrative
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="h-12 border-t border-white/10 px-12 flex items-center justify-between text-[9px] uppercase tracking-[0.2em] text-white/30 font-light">
        <div className="flex gap-8">
          <span>FlowState Protocol v1.0</span>
          <span className="text-brand/50 italic">Presence Established</span>
        </div>
        <div>© 2024 Arushirana Management</div>
      </footer>

      {/* Modals - Retain original logic but apply refined theme */}
      <AnimatePresence>
        {isUnloadOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-8">
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setIsUnloadOpen(false)}
              className="absolute inset-0 bg-black/95 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }}
              className="relative w-full max-w-2xl bg-[#0a0a0a] border border-white/10 p-12 space-y-8 shadow-2xl"
            >
              <div className="space-y-4">
                <p className="text-[11px] uppercase tracking-[0.4em] text-brand font-semibold italic">Multimodal Capture</p>
                <h3 className="text-4xl font-serif italic text-white">The Brain Dump</h3>
                <p className="text-xs text-white/40 uppercase tracking-widest font-light">Surrender your thoughts to the machine.</p>
              </div>
              
              <div className="space-y-6 max-h-[50vh] overflow-y-auto px-1 pr-4 custom-scrollbar">
                <div className="space-y-2">
                  <p className="text-[10px] uppercase tracking-[0.3em] text-brand font-bold">Immediate Focus</p>
                  <textarea 
                    autoFocus
                    placeholder="What needs to happen right now?"
                    className="w-full h-24 bg-white/[0.03] border border-white/10 p-4 text-white text-sm outline-none focus:border-brand transition-all resize-none font-light placeholder:text-white/10"
                    id="immediate-focus-input"
                  />
                </div>
                
                <div className="space-y-2">
                  <p className="text-[10px] uppercase tracking-[0.3em] text-white/40 font-bold">The Horizon</p>
                  <textarea 
                    placeholder="What's coming up next?"
                    className="w-full h-24 bg-white/[0.03] border border-white/10 p-4 text-white text-sm outline-none focus:border-brand transition-all resize-none font-light placeholder:text-white/10"
                    id="future-horizon-input"
                  />
                </div>

                <div className="space-y-2">
                  <p className="text-[10px] uppercase tracking-[0.3em] text-white/40 font-bold">Nuance & Metadata</p>
                  <textarea 
                    placeholder="Add task descriptions, vibes, or general mind-noise..."
                    className="w-full h-32 bg-white/[0.03] border border-white/10 p-4 text-white text-sm outline-none focus:border-brand transition-all resize-none font-light placeholder:text-white/10"
                    id="brain-dump-input"
                  />
                </div>
              </div>
              
              <button 
                onClick={async () => {
                  const now = (document.getElementById('immediate-focus-input') as HTMLTextAreaElement).value;
                  const next = (document.getElementById('future-horizon-input') as HTMLTextAreaElement).value;
                  const context = (document.getElementById('brain-dump-input') as HTMLTextAreaElement).value;
                  
                  if (!now.trim() && !next.trim() && !context.trim() || !user) return;
                  
                  const btn = document.getElementById('brain-dump-submit');
                  if (btn) btn.innerText = "Sifting Through Chaos...";

                  const combinedInput = `
                    IMMEDIATE FOCUS: ${now}
                    FUTURE HORIZON: ${next}
                    GENERAL CONTEXT & DESCRIPTIONS: ${context}
                  `;

                  const result = await parseBrainDump(combinedInput);
                  for (const t of result.tasks) {
                    await addDoc(collection(db, 'users', user.uid, 'tasks'), {
                      ...t,
                      userId: user.uid,
                      status: 'todo',
                      createdAt: new Date().toISOString(),
                      scheduledAt: null,
                      autoDraft: await generateAutoDraft(t.title)
                    });
                  }
                  setIsUnloadOpen(false);
                }}
                id="brain-dump-submit"
                className="w-full py-5 bg-brand text-black text-[11px] uppercase tracking-[0.2em] font-bold transition-all hover:bg-white"
              >
                Sync to Flow
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {activeChatTask && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-8">
            <motion.div 
               initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
               onClick={() => setActiveChatTask(null)}
               className="absolute inset-0 bg-black/95 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}
              className="relative w-full max-w-xl bg-[#0a0a0a] border border-white/10 flex flex-col h-[80vh] shadow-2xl"
            >
              <div className="p-8 border-b border-white/10 flex items-center justify-between">
                <div>
                  <p className="text-[9px] uppercase tracking-[0.3em] text-brand font-semibold italic mb-1">Body Doubling</p>
                  <h3 className="text-xl font-serif italic text-white">{activeChatTask.title}</h3>
                </div>
                <button onClick={() => setActiveChatTask(null)} className="text-white/30 hover:text-white transition-colors">✕</button>
              </div>
              
              <div className="flex-1 overflow-y-auto p-8 space-y-12">
                 <BiteList task={activeChatTask} />
              </div>

              {activeChatTask.autoDraft && (
                <div className="p-8 bg-white/[0.02] border-t border-white/10">
                  <p className="text-[9px] uppercase tracking-[0.3em] text-white/30 mb-2 italic">Automated Starting Point</p>
                  <p className="text-sm text-white font-light italic leading-relaxed">"{activeChatTask.autoDraft}"</p>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showNarrative && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-8">
            <motion.div 
               initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
               onClick={() => setShowNarrative(false)}
               className="absolute inset-0 bg-black/98 backdrop-blur-2xl"
            />
            <motion.div
              initial={{ opacity: 0, scale: 1.05 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.05 }}
              className="relative w-full max-w-3xl bg-transparent p-12 text-center space-y-16 max-h-[90vh] overflow-y-auto scrollbar-hide"
            >
              <div className="space-y-6">
                <p className="text-[11px] uppercase tracking-[0.5em] text-brand font-semibold italic">The Archive</p>
                <h2 className="text-6xl md:text-8xl font-serif italic text-white italic tracking-tight">The Weekly <br/> Narrative</h2>
                <div className="h-[1px] w-24 bg-brand mx-auto" />
                <p className="text-white/30 uppercase tracking-[0.2em] text-[10px]">{new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</p>
              </div>

              <div className="prose prose-invert max-w-none text-left space-y-8">
                <div className="text-white/70 font-light leading-loose text-lg first-letter:text-4xl first-letter:font-serif first-letter:text-brand first-letter:mr-1">
                  <Markdown>{narrativeContent || "The machine is composing your story..."}</Markdown>
                </div>
              </div>

              <button 
                onClick={() => setShowNarrative(false)}
                className="px-16 py-5 border border-white text-white text-[11px] uppercase tracking-[0.3em] font-bold hover:bg-white hover:text-black transition-all"
              >
                Conclude Ceremony
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function BiteList({ task }: { task: Task }) {
  const [bites, setBites] = useState<string[]>([]);
  const [encouragement, setEncouragement] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const data = await generateMicroBites(task.title, task.description || '');
      setBites(data.bites);
      setEncouragement(data.encouragement);
      setLoading(false);
    }
    load();
  }, [task]);

  if (loading) return <div className="text-[10px] uppercase tracking-[0.3em] text-white/20 animate-pulse font-serif italic">Synthesizing fragments...</div>;

  return (
    <div className="space-y-12">
      <div className="space-y-4">
        <p className="text-[11px] uppercase tracking-[0.4em] text-white/40 pb-2 border-b border-white/5">Encouragement</p>
        <p className="text-lg font-serif italic text-white/80 leading-relaxed">"{encouragement}"</p>
      </div>
      <div className="space-y-8">
        <p className="text-[11px] uppercase tracking-[0.4em] text-white/40 pb-2 border-b border-white/5">Micro-Actions</p>
        {bites.map((bite, i) => (
          <motion.div 
            key={i}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.1 }}
            className="flex items-start gap-6 group"
          >
            <span className="text-[10px] font-mono text-brand border border-brand/30 w-6 h-6 flex items-center justify-center shrink-0">0{i + 1}</span>
            <p className="text-sm text-white/60 font-light group-hover:text-white transition-colors">{bite}</p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

