import { useEffect, useRef, useState } from "react"

const UploadPopup = ({ onFilesSelected, onDrop, onClose, isTransferring, uploadedFiles }) => {
    const inputRef = useRef(null)
    const dialogRef = useRef(null)
    const [isDragging, setIsDragging] = useState(false)

    useEffect(() => {
        const previousFocus = document.activeElement
        dialogRef.current.focus()
        return () => previousFocus?.focus()
    }, [])

    const handleKeyDown = event => {
        if(event.key === "Escape" && !isTransferring)
            onClose()
        if(event.key === "Tab") {
            const buttons = Array.from(dialogRef.current.querySelectorAll("button:not(:disabled)"))
            if(!buttons.length) {
                event.preventDefault()
                return
            }
            const first = buttons[0]
            const last = buttons[buttons.length - 1]
            if(event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
                event.preventDefault()
                last.focus()
            } else if(!event.shiftKey && (document.activeElement === last || document.activeElement === dialogRef.current)) {
                event.preventDefault()
                first.focus()
            }
        }
    }

    return (
        <div className="popup-overlay" onClick={event => {
            if(event.target === event.currentTarget && !isTransferring)
                onClose()
        }}>
            <div className="popup-content file-upload-popup" role="dialog" aria-modal="true"
                aria-label="Upload" tabIndex={-1} ref={dialogRef} onKeyDown={handleKeyDown}>
                <div className={"file-upload-dropzone" + (isDragging ? " dragging" : "")}
                    onDragOver={event => {
                        event.preventDefault()
                        if(!isTransferring) setIsDragging(true)
                    }}
                    onDragLeave={event => {
                        if(!event.currentTarget.contains(event.relatedTarget)) setIsDragging(false)
                    }}
                    onDrop={event => {
                        setIsDragging(false)
                        onDrop(event)
                    }}>
                    <p>Drag files or folders here</p>
                    <input type="file" multiple ref={inputRef} onChange={onFilesSelected}
                        className="hidden-input" aria-label="Choose files to upload" disabled={isTransferring} />
                    <div className="file-upload-actions">
                        <button className="file-button" disabled={isTransferring} onClick={() => inputRef.current.click()}>
                            Choose files
                        </button>
                        <button className="back-button" disabled={isTransferring} onClick={onClose}>Close</button>
                    </div>
                    {isTransferring && (
                        <div className="transfer-progress" role="status" aria-live="polite">
                            <progress className="progress-bar" aria-label="Upload progress" />
                            <span>Uploading… {uploadedFiles} files uploaded</span>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}

export default UploadPopup
