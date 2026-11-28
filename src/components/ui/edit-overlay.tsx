'use client';

import { useState } from 'react';
import { X, Save } from 'lucide-react';

interface EditableElement {
  id: string;
  type: 'text' | 'color';
  label: string;
  selector: string;
  value: string;
}

export function EditOverlay() {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedElement, setSelectedElement] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [hoveredSelector, setHoveredSelector] = useState<string | null>(null);

  const editables: EditableElement[] = [
    {
      id: 'hero-title',
      type: 'text',
      label: 'Título Principal (Hero)',
      selector: 'h1',
      value: '"Mais do que um bronze, uma experiência de cuidado, beleza e confiança."',
    },
    {
      id: 'special-protocols-title',
      type: 'text',
      label: 'Protocolos Especiais - Título',
      selector: 'h2',
      value: 'Protocolos especiais UP',
    },
    {
      id: 'services-title',
      type: 'text',
      label: 'Serviços - Título',
      selector: 'h2:nth-of-type(2)',
      value: 'Uma experiência pensada para o seu momento.',
    },
  ];

  const handleElementClick = (element: EditableElement) => {
    setSelectedElement(element.id);
    setEditValue(element.value);
  };

  const handleUpdate = () => {
    if (!selectedElement) return;

    const element = editables.find((e) => e.id === selectedElement);
    if (!element) return;

    const target = document.querySelector(element.selector);
    if (target) {
      if (element.type === 'text') {
        target.textContent = editValue;
      }
      // Aqui você pode adicionar salvar em banco de dados
    }

    setSelectedElement(null);
    setEditValue('');
  };

  const handleMouseEnter = (selector: string) => {
    setHoveredSelector(selector);
    const target = document.querySelector(selector);
    if (target) {
      (target as HTMLElement).style.outline = '3px solid #c18b2d';
      (target as HTMLElement).style.outlineOffset = '2px';
    }
  };

  const handleMouseLeave = () => {
    if (hoveredSelector) {
      const target = document.querySelector(hoveredSelector);
      if (target) {
        (target as HTMLElement).style.outline = 'none';
      }
    }
    setHoveredSelector(null);
  };

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 z-40 flex items-center gap-2 bg-bronze px-4 py-3 rounded-full text-white font-semibold hover:bg-bronze-dark transition-colors shadow-lg"
      >
        ✏️ Editar Página
      </button>
    );
  }

  return (
    <>
      {/* Overlay Escuro */}
      <div
        className="fixed inset-0 z-40 bg-black/30 backdrop-blur-sm"
        onClick={() => setIsOpen(false)}
      />

      {/* Painel de Edição */}
      <div className="fixed bottom-6 right-6 z-50 w-96 max-h-[80vh] bg-white rounded-lg shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="bg-gradient-to-r from-bronze to-bronze-dark p-4 text-white flex items-center justify-between">
          <h3 className="font-semibold text-lg">Editar Página</h3>
          <button
            onClick={() => setIsOpen(false)}
            className="p-1 hover:bg-white/20 rounded transition"
          >
            <X size={20} />
          </button>
        </div>

        {/* Conteúdo */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {editables.map((element) => (
            <div
              key={element.id}
              onClick={() => handleElementClick(element)}
              onMouseEnter={() => handleMouseEnter(element.selector)}
              onMouseLeave={handleMouseLeave}
              className={`p-3 border-2 rounded cursor-pointer transition ${
                selectedElement === element.id
                  ? 'border-bronze bg-bronze/5'
                  : 'border-brown/20 hover:border-bronze/50'
              }`}
            >
              <p className="text-sm font-semibold text-brown">{element.label}</p>
              <p className="text-xs text-brown/60 mt-1 line-clamp-2">
                {element.value}
              </p>
            </div>
          ))}
        </div>

        {/* Editor de Valor Selecionado */}
        {selectedElement && (
          <div className="border-t border-brown/10 p-4 space-y-3 bg-ivory">
            <label className="text-sm font-semibold text-brown block">
              Editar Conteúdo
            </label>
            <textarea
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              className="w-full p-3 border-2 border-bronze/30 rounded focus:border-bronze focus:outline-none resize-none h-24 text-sm"
            />
            <div className="flex gap-2">
              <button
                onClick={handleUpdate}
                className="flex-1 bg-bronze text-white py-2 rounded font-semibold hover:bg-bronze-dark transition flex items-center justify-center gap-2"
              >
                <Save size={16} />
                Atualizar
              </button>
              <button
                onClick={() => setSelectedElement(null)}
                className="flex-1 bg-brown/10 text-brown py-2 rounded font-semibold hover:bg-brown/20 transition"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
