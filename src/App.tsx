/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { GoogleGenAI, Type } from "@google/genai";
import { 
  Camera, 
  Upload, 
  Sparkles, 
  Copy, 
  Check, 
  RefreshCw, 
  Image as ImageIcon,
  DollarSign,
  FileText,
  Tag,
  Loader2
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "./lib/utils";

// --- Types ---

const CONDITIONS = [
  { id: "new", label: "New", description: "Brand new, unused, unopened" },
  { id: "open-box", label: "Open Box", description: "Excellent condition, original packaging" },
  { id: "excellent", label: "Excellent", description: "Like new, minimal signs of use" },
  { id: "good", label: "Good", description: "Normal wear, fully functional" },
  { id: "fair", label: "Fair", description: "Noticeable wear, still functional" },
  { id: "poor", label: "Poor", description: "Heavy wear, for parts or repair" },
];

interface ListingResult {
  title: string;
  description: string;
  priceRange: string;
  condition: string;
  keyFeatures: string[];
}

// --- App Component ---

export default function App() {
  const [image, setImage] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<ListingResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [selectedCondition, setSelectedCondition] = useState<string>("excellent");
  const [extraDetails, setExtraDetails] = useState<string>("");

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        setImage(reader.result as string);
        setResult(null);
        setError(null);
      };
      reader.readAsDataURL(file);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "image/*": [] },
    multiple: false,
  } as any);

  const generateListing = async () => {
    if (!image) return;

    setIsAnalyzing(true);
    setError(null);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
      
      let base64Data: string;
      let mimeType: string;

      if (image.startsWith("data:")) {
        // Handle local uploads
        base64Data = image.split(",")[1];
        mimeType = image.split(";")[0].split(":")[1];
      } else {
        // Handle sample URLs
        const response = await fetch(image);
        const blob = await response.blob();
        mimeType = blob.type;
        const arrayBuffer = await blob.arrayBuffer();
        base64Data = btoa(
          new Uint8Array(arrayBuffer).reduce(
            (data, byte) => data + String.fromCharCode(byte),
            ""
          )
        );
      }

      const conditionLabel = CONDITIONS.find(c => c.id === selectedCondition)?.label || selectedCondition;
      const prompt = `Analyze this product image and generate a high-converting eBay listing. 
      The item is in "${conditionLabel}" condition. 
      ${extraDetails ? `Additional details provided by the user: "${extraDetails}"` : ""}

      Please follow these strict templates for the title and description:

      🏷️ Title Strategy
      Formula: [Brand/Maker] + [Pattern/Color] + [Item Name] + [Era/Style] + [Condition Keyword]
      Example: Vintage Pyrex Pink Gooseberry 1.5qt Cinderella Bowl 442 MCM Mint

      📝 The Description Template
      [Catchy Headline: e.g., Stunning Mid-Century Modern Centerpiece!]

      OVERVIEW
      This beautiful [Item Name] is a classic example of [Era, e.g., 1950s/1980s] design. Featuring a vibrant [Color] and the iconic [Pattern Name], it’s the perfect addition to a [Cottagecore/MCM/Boho] kitchen or display shelf.

      DETAILS
      Brand/Maker: [e.g., Pyrex, Homer Laughlin, Blenko]
      Pattern/Collection: [e.g., Butterfly Gold, Art Deco]
      Material: [e.g., Milk Glass, Glazed Ceramic, Hand-blown Glass]
      Markings: [e.g., "Stamped with HLC Logo on bottom" or "Unmarked"]

      CONDITION
      Overall Grade: [Select one: Mint / Excellent / Great / Good Vintage Condition]
      Specifics: [e.g., No chips, cracks, or flea bites. Some very light utensil marks visible only under direct light. No "DWD" (Dishwasher Damage) to the paint.]

      Note: Please review all photos carefully as they are part of the description.

      Please adjust the price range and details accordingly to reflect the condition and any provided details accurately.`;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [
          {
            parts: [
              { text: prompt },
              { inlineData: { data: base64Data, mimeType } }
            ]
          }
        ],
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: "eBay title following the formula: [Brand/Maker] + [Pattern/Color] + [Item Name] + [Era/Style] + [Condition Keyword]" },
              description: { type: Type.STRING, description: "Product description following the requested multi-section template (Headline, Overview, Details, Condition)" },
              priceRange: { type: Type.STRING, description: "Suggested price range in USD (e.g. '$45 - $55')" },
              condition: { type: Type.STRING, description: "Overall Grade (e.g. 'Mint', 'Excellent', 'Great', 'Good Vintage Condition')" },
              keyFeatures: { 
                type: Type.ARRAY, 
                items: { type: Type.STRING },
                description: "List of 3-5 key features or selling points"
              }
            },
            required: ["title", "description", "priceRange", "condition", "keyFeatures"]
          }
        }
      });

      const text = response.text;
      if (text) {
        setResult(JSON.parse(text));
      } else {
        throw new Error("Failed to generate listing content.");
      }
    } catch (err) {
      console.error("Generation error:", err);
      setError("Something went wrong while analyzing the image. Please try again.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const reset = () => {
    setImage(null);
    setResult(null);
    setError(null);
    setExtraDetails("");
  };

  const trySample = () => {
    // A sample image of a vintage camera
    setImage("https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=800&q=80");
    setResult(null);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-[#F5F5F4] text-[#1C1917] font-sans selection:bg-orange-200">
      {/* Header */}
      <header className="border-b border-[#E7E5E4] bg-white/80 backdrop-blur-md sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-orange-500 p-1.5 rounded-lg">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight">Listing Genie</h1>
          </div>
          <button 
            onClick={reset}
            className="text-sm font-medium text-[#78716C] hover:text-[#1C1917] transition-colors flex items-center gap-1.5"
          >
            <RefreshCw className="w-4 h-4" />
            Start Over
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          
          {/* Left Column: Image Upload/Preview */}
          <div className="lg:col-span-5 space-y-6">
            <div className="sticky top-24">
              <h2 className="text-sm font-bold uppercase tracking-widest text-[#A8A29E] mb-4">
                Step 1: Upload Photo
              </h2>
              
              {!image ? (
                <div 
                  {...getRootProps()} 
                  className={cn(
                    "aspect-square rounded-3xl border-2 border-dashed border-[#D6D3D1] bg-white flex flex-col items-center justify-center p-8 text-center cursor-pointer transition-all hover:border-orange-400 hover:bg-orange-50/30",
                    isDragActive && "border-orange-500 bg-orange-50"
                  )}
                >
                  <input {...getInputProps()} />
                  <div className="w-16 h-16 bg-orange-100 rounded-full flex items-center justify-center mb-4">
                    <Upload className="w-8 h-8 text-orange-600" />
                  </div>
                  <p className="text-lg font-medium">Drop your product photo here</p>
                  <p className="text-sm text-[#78716C] mt-2">or click to browse files</p>
                  
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      trySample();
                    }}
                    className="mt-6 px-4 py-2 bg-[#F5F5F4] hover:bg-[#E7E5E4] text-[#44403C] rounded-full text-xs font-bold transition-colors border border-[#D6D3D1]"
                  >
                    Try a sample image
                  </button>

                  <div className="mt-8 flex items-center gap-2 text-xs font-semibold text-[#A8A29E] uppercase tracking-wider">
                    <Camera className="w-4 h-4" />
                    Camera support included
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="relative group aspect-square rounded-3xl overflow-hidden shadow-xl bg-white ring-1 ring-black/5">
                    <img 
                      src={image} 
                      alt="Product preview" 
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <button 
                        onClick={() => setImage(null)}
                        className="bg-white text-black px-4 py-2 rounded-full text-sm font-bold hover:bg-orange-500 hover:text-white transition-all transform hover:scale-105"
                      >
                        Change Photo
                      </button>
                    </div>
                  </div>
                  
                  {!result && (
                    <div className="space-y-6">
                      <div className="bg-white rounded-3xl p-6 shadow-sm border border-[#E7E5E4]">
                        <h3 className="text-sm font-bold uppercase tracking-widest text-[#A8A29E] mb-4">
                          Select Condition
                        </h3>
                        <div className="grid grid-cols-2 gap-2">
                          {CONDITIONS.map((c) => (
                            <button
                              key={c.id}
                              onClick={() => setSelectedCondition(c.id)}
                              className={cn(
                                "px-4 py-3 rounded-xl text-xs font-bold transition-all border text-left flex flex-col gap-1",
                                selectedCondition === c.id 
                                  ? "bg-orange-500 text-white border-orange-500 shadow-md shadow-orange-100" 
                                  : "bg-white text-[#44403C] border-[#E7E5E4] hover:border-orange-200 hover:bg-orange-50/50"
                              )}
                            >
                              <span>{c.label}</span>
                              <span className={cn(
                                "text-[10px] font-medium opacity-70",
                                selectedCondition === c.id ? "text-white" : "text-[#78716C]"
                              )}>
                                {c.description}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="bg-white rounded-3xl p-6 shadow-sm border border-[#E7E5E4]">
                        <h3 className="text-sm font-bold uppercase tracking-widest text-[#A8A29E] mb-4">
                          Extra Details (Optional)
                        </h3>
                        <textarea
                          value={extraDetails}
                          onChange={(e) => setExtraDetails(e.target.value)}
                          placeholder="Add any specific details, flaws, or unique features..."
                          className="w-full h-32 p-4 rounded-xl border border-[#E7E5E4] focus:border-orange-500 focus:ring-1 focus:ring-orange-500 outline-none transition-all text-sm font-medium resize-none bg-[#F5F5F4]/30"
                        />
                      </div>

                      <button
                        onClick={generateListing}
                        disabled={isAnalyzing}
                        className="w-full bg-[#1C1917] text-white py-4 rounded-2xl font-bold flex items-center justify-center gap-3 hover:bg-orange-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-orange-200"
                      >
                        {isAnalyzing ? (
                          <>
                            <Loader2 className="w-5 h-5 animate-spin" />
                            Analyzing Item...
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-5 h-5" />
                            Generate Listing
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {error && (
                <div className="mt-4 p-4 bg-red-50 text-red-600 rounded-xl text-sm font-medium border border-red-100">
                  {error}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Results */}
          <div className="lg:col-span-7">
            <h2 className="text-sm font-bold uppercase tracking-widest text-[#A8A29E] mb-4">
              Step 2: Review & Copy
            </h2>

            <AnimatePresence mode="wait">
              {!result ? (
                <motion.div 
                  key="placeholder"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="bg-white/50 border border-[#E7E5E4] rounded-3xl p-12 flex flex-col items-center justify-center text-center h-full min-h-[400px]"
                >
                  <div className="w-20 h-20 bg-[#F5F5F4] rounded-full flex items-center justify-center mb-6">
                    <ImageIcon className="w-10 h-10 text-[#D6D3D1]" />
                  </div>
                  <h3 className="text-xl font-semibold text-[#44403C]">No listing generated yet</h3>
                  <p className="text-[#78716C] mt-2 max-w-xs">
                    Upload a photo and click "Generate Listing" to see the magic happen.
                  </p>
                </motion.div>
              ) : (
                <motion.div 
                  key="results"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="space-y-6 pb-20"
                >
                  {/* Title Section */}
                  <div className="bg-white rounded-3xl p-6 shadow-sm border border-[#E7E5E4] group">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-600">
                        <Tag className="w-4 h-4" />
                        Optimized Title
                      </div>
                      <button 
                        onClick={() => copyToClipboard(result.title, 'title')}
                        className="p-2 hover:bg-orange-50 rounded-lg transition-colors text-[#78716C] hover:text-orange-600"
                      >
                        {copiedField === 'title' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                    <p className="text-xl font-bold leading-tight">{result.title}</p>
                  </div>

                  {/* Price & Condition Grid */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-white rounded-3xl p-6 shadow-sm border border-[#E7E5E4]">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-green-600 mb-2">
                        <DollarSign className="w-4 h-4" />
                        Suggested Price
                      </div>
                      <p className="text-2xl font-black text-[#1C1917]">{result.priceRange}</p>
                    </div>
                    <div className="bg-white rounded-3xl p-6 shadow-sm border border-[#E7E5E4]">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-600 mb-2">
                        <RefreshCw className="w-4 h-4" />
                        Condition
                      </div>
                      <p className="text-2xl font-black text-[#1C1917]">{result.condition}</p>
                    </div>
                  </div>

                  {/* Key Features */}
                  <div className="bg-white rounded-3xl p-6 shadow-sm border border-[#E7E5E4]">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-purple-600">
                        <Sparkles className="w-4 h-4" />
                        Key Selling Points
                      </div>
                      <button 
                        onClick={() => copyToClipboard(result.keyFeatures.join("\n"), 'features')}
                        className="p-2 hover:bg-orange-50 rounded-lg transition-colors text-[#78716C] hover:text-orange-600"
                      >
                        {copiedField === 'features' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                    <div className="text-sm font-medium text-[#44403C] whitespace-pre-wrap leading-relaxed">
                      {result.keyFeatures.join("\n")}
                    </div>
                  </div>

                  {/* Description Section */}
                  <div className="bg-white rounded-3xl p-6 shadow-sm border border-[#E7E5E4]">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-600">
                        <FileText className="w-4 h-4" />
                        Product Description
                      </div>
                      <button 
                        onClick={() => copyToClipboard(result.description, 'desc')}
                        className="p-2 hover:bg-orange-50 rounded-lg transition-colors text-[#78716C] hover:text-orange-600"
                      >
                        {copiedField === 'desc' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                    <div className="prose prose-sm max-w-none text-[#44403C] leading-relaxed whitespace-pre-wrap">
                      {result.description}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </main>

      {/* Footer Toast */}
      <AnimatePresence>
        {copiedField && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-8 left-1/2 -translate-x-1/2 bg-[#1C1917] text-white px-6 py-3 rounded-full shadow-2xl flex items-center gap-3 z-50"
          >
            <Check className="w-4 h-4 text-green-400" />
            <span className="text-sm font-bold tracking-wide uppercase">Copied to clipboard</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
