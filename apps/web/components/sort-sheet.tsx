'use client'

import { useRef } from 'react'

import { CheckIcon, SortIcon } from './icons'

interface SortSheetProps {
  options: readonly { key: string; label: string }[]
  value: string
  onSelect: (key: string) => void
}

export function SortSheet({ options, value, onSelect }: SortSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const current = options.find((option) => option.key === value) ?? options[0]

  return (
    <>
      <button aria-haspopup="dialog" aria-label={`정렬: ${current.label}`} className="sort-trigger" onClick={() => dialogRef.current?.showModal()} type="button">
        {current.label}<SortIcon />
      </button>
      {/* 바깥을 누르면 이벤트 대상이 dialog 자신이다. 안쪽 내용은 sort-sheet-body 가 모두 덮는다. */}
      <dialog aria-label="정렬" className="sort-sheet" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close() }} ref={dialogRef}>
        <div className="sort-sheet-body">
          <h2>정렬</h2>
          {options.map((option) => (
            <button
              aria-pressed={option.key === value}
              key={option.key}
              onClick={() => { dialogRef.current?.close(); if (option.key !== value) onSelect(option.key) }}
              type="button"
            >
              {option.label}{option.key === value ? <CheckIcon /> : null}
            </button>
          ))}
        </div>
      </dialog>
    </>
  )
}
