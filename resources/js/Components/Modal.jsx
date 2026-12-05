import {
    Dialog,
    DialogPanel,
    Transition,
    TransitionChild,
} from '@headlessui/react';

/**
 * Modal
 *
 * @param {Object} props
 * @param {boolean} [props.show=false]      - Whether the modal is visible.
 * @param {string} [props.maxWidth='2xl']   - One of 'sm'|'md'|'lg'|'xl'|'2xl'|'full'. 'full' renders
 *        the panel at the entire viewport size (no centering/padding, internal scroll) instead of a
 *        centered, width-capped card.
 * @param {boolean} [props.closeable=true]  - Whether the backdrop/Escape can close the modal.
 * @param {() => void} [props.onClose]      - Called when the modal requests to close.
 * @return {JSX.Element}
 *
 * Logic: Delegates open/close transitions to Headless UI's Dialog/Transition. When
 * `maxWidth === 'full'`, the outer container drops its centering padding and the panel grows to
 * fill the viewport (`h-[100dvh] w-full rounded-none`) so callers can render content that takes up
 * the whole view, such as a full-screen overview; every other `maxWidth` keeps the original
 * centered, width-capped card behavior unchanged.
 */
export default function Modal({
    children,
    show = false,
    maxWidth = '2xl',
    closeable = true,
    onClose = () => {},
}) {
    const close = () => {
        if (closeable) {
            onClose();
        }
    };

    const isFullScreen = maxWidth === 'full';

    const maxWidthClass = {
        sm: 'sm:max-w-sm',
        md: 'sm:max-w-md',
        lg: 'sm:max-w-lg',
        xl: 'sm:max-w-xl',
        '2xl': 'sm:max-w-2xl',
        full: 'sm:max-w-full',
    }[maxWidth];

    return (
        <Transition show={show} leave="duration-200">
            <Dialog
                as="div"
                id="modal"
                className={
                    isFullScreen
                        ? 'fixed inset-0 z-50 flex transform overflow-y-auto transition-all'
                        : 'fixed inset-0 z-50 flex transform items-center overflow-y-auto px-4 py-6 transition-all sm:px-0'
                }
                onClose={close}
            >
                <TransitionChild
                    enter="ease-out duration-300"
                    enterFrom="opacity-0"
                    enterTo="opacity-100"
                    leave="ease-in duration-200"
                    leaveFrom="opacity-100"
                    leaveTo="opacity-0"
                >
                    <div className="absolute inset-0 bg-gray-500/75" />
                </TransitionChild>

                <TransitionChild
                    enter="ease-out duration-300"
                    enterFrom="opacity-0 translate-y-4 sm:translate-y-0 sm:scale-95"
                    enterTo="opacity-100 translate-y-0 sm:scale-100"
                    leave="ease-in duration-200"
                    leaveFrom="opacity-100 translate-y-0 sm:scale-100"
                    leaveTo="opacity-0 translate-y-4 sm:translate-y-0 sm:scale-95"
                >
                    <DialogPanel
                        className={
                            isFullScreen
                                ? `h-[100dvh] w-full transform overflow-y-auto bg-white dark:bg-slate-800 shadow-xl transition-all sm:w-full ${maxWidthClass}`
                                : `mb-6 transform overflow-hidden rounded-lg bg-white dark:bg-slate-800 shadow-xl transition-all sm:mx-auto sm:w-full ${maxWidthClass}`
                        }
                    >
                        {children}
                    </DialogPanel>
                </TransitionChild>
            </Dialog>
        </Transition>
    );
}
