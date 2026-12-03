import { useState } from 'react';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import type { GeneratedSkeletonPackage, HierarchyNode } from '../engine/types';
import type { SkeletonLayerView } from './ThreeJSkeletonViewer';

interface HierarchyTreePanelProps {
  skeleton: GeneratedSkeletonPackage | null;
  activeLayer: SkeletonLayerView;
  selectedBoneId: string | null;
  selectedJointId: string | null;
  onSelectBone: (id: string) => void;
  onSelectJoint: (id: string) => void;
}

function TreeBranch({
  node,
  depth,
  selectedBoneId,
  onSelectBone,
  searchTerm,
}: {
  node: HierarchyNode;
  depth: number;
  selectedBoneId: string | null;
  onSelectBone: (id: string) => void;
  searchTerm: string;
}) {
  const [expanded, setExpanded] = useState(depth < 3);

  const matchesSearch =
    searchTerm.length === 0 ||
    node.name.toLowerCase().includes(searchTerm) ||
    node.anatomicalName.toLowerCase().includes(searchTerm);

  const hasMatchingDescendant = (n: HierarchyNode): boolean => {
    if (
      n.name.toLowerCase().includes(searchTerm) ||
      n.anatomicalName.toLowerCase().includes(searchTerm)
    ) {
      return true;
    }
    return n.children.some(hasMatchingDescendant);
  };

  if (searchTerm && !matchesSearch && !hasMatchingDescendant(node)) {
    return null;
  }

  const isSelected = node.id === selectedBoneId;
  const hasChildren = node.children.length > 0;
  const isOpen = searchTerm ? true : expanded;

  return (
    <div>
      <div
        className={`flex min-h-[44px] lg:min-h-0 cursor-pointer items-center justify-between rounded px-2 py-2 lg:py-1 text-xs transition-colors ${
          isSelected
            ? 'bg-amber-500/20 text-amber-300'
            : 'text-slate-300 hover:bg-slate-800/70'
        }`}
        style={{ paddingLeft: `${depth * 12 + 6}px` }}
        onClick={() => onSelectBone(node.id)}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          {hasChildren ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setExpanded(!expanded);
              }}
              className="flex min-h-[36px] min-w-[36px] lg:min-h-0 lg:min-w-0 items-center justify-center rounded text-slate-500 hover:text-slate-200"
              aria-label="Toggle children"
            >
              {isOpen ? <ChevronDown className="h-4 w-4 lg:h-3.5 lg:w-3.5" /> : <ChevronRight className="h-4 w-4 lg:h-3.5 lg:w-3.5" />}
            </button>
          ) : (
            <span className="inline-block w-9 lg:w-3.5 shrink-0" />
          )}
          <span className="truncate font-mono text-xs lg:text-[11px]">{node.name}</span>
        </div>
        <span className="ml-2 shrink-0 font-mono text-[11px] lg:text-[10px] tabular-nums text-slate-500">
          {(node.length * 100).toFixed(1)} cm
        </span>
      </div>
      {hasChildren && isOpen && (
        <div>
          {node.children.map((child) => (
            <TreeBranch
              key={child.id}
              node={child}
              depth={depth + 1}
              selectedBoneId={selectedBoneId}
              onSelectBone={onSelectBone}
              searchTerm={searchTerm}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function HierarchyTreePanel({
  skeleton,
  activeLayer,
  selectedBoneId,
  selectedJointId,
  onSelectBone,
  onSelectJoint,
}: HierarchyTreePanelProps) {
  const [search, setSearch] = useState('');
  const [listMode, setListMode] = useState<'bones' | 'joints'>('bones');

  if (!skeleton) {
    return (
      <div className="p-4 text-xs text-slate-500">
        No skeleton loaded. Generate a skeleton to inspect its hierarchy.
      </div>
    );
  }

  const term = search.trim().toLowerCase();
  const tree =
    activeLayer === 'anatomical' ? skeleton.anatomicalHierarchy : skeleton.animationHierarchy;
  const joints =
    activeLayer === 'anatomical' ? skeleton.anatomicalJoints : skeleton.animationJoints;
  const filteredJoints = term
    ? joints.filter(
        (j) =>
          j.name.toLowerCase().includes(term) ||
          j.anatomicalName.toLowerCase().includes(term) ||
          j.category.toLowerCase().includes(term)
      )
    : joints;

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-slate-800/80 p-3 space-y-2.5">
        <div className="grid grid-cols-2 gap-1 rounded-md bg-slate-900 p-1">
          <button
            type="button"
            onClick={() => setListMode('bones')}
            className={`min-h-[40px] lg:min-h-0 rounded px-2 py-1.5 lg:py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              listMode === 'bones'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Bones ({activeLayer === 'anatomical' ? skeleton.metadata.anatomicalBoneCount : skeleton.metadata.animationBoneCount})
          </button>
          <button
            type="button"
            onClick={() => setListMode('joints')}
            className={`min-h-[40px] lg:min-h-0 rounded px-2 py-1.5 lg:py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              listMode === 'joints'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Joints ({joints.length})
          </button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3.5 lg:left-2.5 lg:top-2 h-4 w-4 lg:h-3.5 lg:w-3.5 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${listMode}...`}
            className="min-h-[44px] lg:min-h-0 w-full rounded-md border border-slate-800 bg-slate-900 py-2 lg:py-1.5 pl-9 lg:pl-8 pr-3 text-sm lg:text-xs text-slate-200 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 pb-6 lg:pb-2">
        {listMode === 'bones' ? (
          tree.map((rootNode) => (
            <TreeBranch
              key={rootNode.id}
              node={rootNode}
              depth={0}
              selectedBoneId={selectedBoneId}
              onSelectBone={onSelectBone}
              searchTerm={term}
            />
          ))
        ) : (
          <div className="space-y-0.5">
            {filteredJoints.map((j) => (
              <div
                key={j.id}
                onClick={() => onSelectJoint(j.id)}
                className={`flex min-h-[48px] lg:min-h-0 cursor-pointer items-center justify-between rounded px-2.5 py-2 lg:py-1.5 text-xs transition-colors ${
                  j.id === selectedJointId
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'text-slate-300 hover:bg-slate-800/70'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate font-mono text-xs lg:text-[11px]">{j.name}</div>
                  <div className="truncate text-[11px] lg:text-[10px] text-slate-500">{j.category.replace(/_/g, ' ')}</div>
                </div>
                <span className="ml-2 shrink-0 font-mono text-[11px] lg:text-[10px] text-cyan-400">
                  {j.rotationAxes.length} DOF
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
