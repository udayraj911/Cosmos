import React from 'react';

export const ObjectInspector = ({ object, onClose }: { object: any, onClose: () => void }) => {
    if (!object) return null;
    return (
        <div className="fixed md:absolute bottom-3 left-3 right-3 md:left-auto md:bottom-auto md:right-4 md:top-4 z-50 bg-slate-900/92 backdrop-blur-md p-4 rounded-xl border border-slate-600 text-white md:w-64 max-h-[45dvh] overflow-y-auto shadow-2xl">
            <div className="flex justify-between items-center mb-2">
                <h3 className="font-bold truncate pr-2">{object.name || 'Celestial Object'}</h3>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close inspector"
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                >
                    ✕
                </button>
            </div>
            <div className="text-sm space-y-1">
                <p>Type: <span className="capitalize">{object.type}</span></p>
                <p>Mass: {object.mass || 50}%</p>
                <p>Gravity: {object.gravity || 50}%</p>
                <p>Position: ({Math.round(object.x)}, {Math.round(object.y)})</p>
            </div>
        </div>
    );
};
