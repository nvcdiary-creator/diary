import React, { useState } from 'react';
import { ShieldCheck, LogIn, Building2, Layers, BarChart3 } from 'lucide-react';
import { MAHASHAKHA_LIST } from '../constants/orgStructure';
import { toNepaliDigits } from '../utils/nepaliBridge';
import homepageImage from '../../homepage.jpg';

interface LoginScreenProps {
  onSignIn: () => Promise<void>;
  loading: boolean;
  error: string | null;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onSignIn, loading, error }) => {
  const [imgError, setImgError] = useState(false);

  return (
    <div
      className="min-h-screen bg-cover bg-center bg-fixed flex flex-col"
      style={{
        backgroundImage: `linear-gradient(rgba(248, 250, 252, 0.5), rgba(248, 250, 252, 0.5)), url(${homepageImage})`,
      }}
    >
      <header className="bg-white/90 backdrop-blur-sm border-b border-slate-200 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {!imgError ? (
              <img
                src="/assets/aistudio/emblem_3f8b5b98.webp"
                alt="नेपालको निशान छाप"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-11 h-11 object-contain shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-md bg-[#007ACC] text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-6 h-6" />
              </div>
            )}
            <div>
              <p className="text-xs font-medium text-red-700">नेपाल सरकार</p>
              <h1 className="text-lg font-bold text-slate-900 leading-tight">
                राष्ट्रिय सतर्कता केन्द्र
              </h1>
            </div>
          </div>
          <span className="text-xs font-medium text-slate-500 hidden sm:inline">
            सिंहदरबार, काठमाडौं · कार्यबोझ विश्लेषण प्रणाली
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-7 space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold text-[#007ACC]">
              कार्यबोझ विश्लेषण पोर्टल
            </p>
            <h2 className="text-3xl font-bold text-slate-900 leading-snug">
              दैनिक कार्यबोझ मापन तथा कार्यबोझ विश्लेषण
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
              महाशाखा र शाखाहरूको दैनिक कार्यसम्पादन,
              उजुरी दर्ता र फर्छ्यौटको विवरण।
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="bg-white/90 backdrop-blur-sm border border-slate-200 rounded-lg p-4 space-y-1.5">
              <Building2 className="w-4 h-4 text-[#007ACC]" />
              <p className="text-sm font-semibold text-slate-900">३ महाशाखा · १३ शाखा</p>
              {/* <p className="text-xs text-slate-600 leading-relaxed">
                प्रशासन, प्राविधिक परीक्षण र प्रहरी महाशाखाको तहगत संरचना।
              </p> */}
            </div>
            <div className="bg-white/90 backdrop-blur-sm border border-slate-200 rounded-lg p-4 space-y-1.5">
              <Layers className="w-4 h-4 text-red-700" />
              <p className="text-sm font-semibold text-slate-900">४ तहको पहुँच नियन्त्रण</p>
              {/* <p className="text-xs text-slate-600 leading-relaxed">
                प्रशासक, महाशाखा प्रमुख, शाखा प्रमुख र अधिकृत तहगत सुरक्षा।
              </p> */}
            </div>
            <div className="bg-white/90 backdrop-blur-sm border border-slate-200 rounded-lg p-4 space-y-1.5">
              <BarChart3 className="w-4 h-4 text-blue-700" />
              <p className="text-sm font-semibold text-slate-900">बहुआयामिक विश्लेषण</p>
              {/* <p className="text-xs text-slate-600 leading-relaxed">
                दैनिक देखि वार्षिक विश्लेषण, Heat-Map र जिल्लाअनुसार विवरण
              </p> */}
            </div>
          </div>

          {/* <div className="bg-white/90 backdrop-blur-sm border border-slate-200 rounded-lg p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">केन्द्रको महाशाखागत संरचना</h3>
            <div className="divide-y divide-slate-100">
              {MAHASHAKHA_LIST.map((m) => (
                <div key={m.id} className="py-2.5 first:pt-0 last:pb-0 flex items-baseline justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-slate-800">
                      {m.code}. {m.name}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {m.shakhas.map((s) => s.name).join(' · ')}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-slate-600 whitespace-nowrap tabular-nums">
                    {toNepaliDigits(m.shakhas.length)} शाखा
                  </span>
                </div>
              ))}
            </div>
          </div> */}
        </section>

        <aside className="lg:col-span-5">
          <div className="bg-white/90 backdrop-blur-sm border border-slate-200 rounded-lg p-6 space-y-5">
            <div className="space-y-1.5 pb-4 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-900">पोर्टलमा प्रवेश गर्नुहोस्</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                आफ्नो Google खातामार्फत कार्यबोझ पोर्टलमा प्रवेश गर्नुहोस्।
                नयाँ प्रयोगकर्ताले लग-इन पछि आफ्नो शाखा छनौट गर्न सक्नुहुनेछ।
              </p>
            </div>

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={onSignIn}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2.5 px-4 py-3 text-sm font-semibold text-white bg-[#007ACC] hover:bg-[#0063A5] rounded-md transition-colors disabled:opacity-60 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              {loading ? 'प्रमाणीकरण हुँदैछ...' : 'Google खाताबाट लग-इन गर्नुहोस्'}
            </button>

            <div className="pt-2 space-y-2 text-xs text-slate-500">
              <p className="font-medium text-slate-700">पहुँच तथा सुपरीवेक्षण नियम:</p>
              <ul className="space-y-1 list-disc list-inside leading-relaxed">
                <li>युजरले आफूले प्रविष्ट गरेको कार्य विवरण मात्र</li>
                <li>शाखा प्रमुखले आफ्नो शाखा अन्तर्गतका सबै अधिकृतको कार्यबोझ विश्लेषण</li>
                <li>महाशाखा प्रमुखले आफ्नो महाशाखा अन्तर्गतका सम्पूर्ण शाखा र अधिकृतको विवरण</li>
              </ul>
            </div>
          </div>
        </aside>
      </main>

      <footer className="bg-white/90 backdrop-blur-sm border-t border-slate-200 py-4 px-6">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          {/* <span>© राष्ट्रिय सतर्कता केन्द्र, सिंहदरबार, काठमाडौं</span> */}
          <span>नेपाली वि.सं.पात्रोमा आधारित</span>
        </div>
      </footer>
    </div>
  );
};
